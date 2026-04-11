import { NextRequest, NextResponse } from "next/server"
import { deleteAgent, readAgent, writeAgent } from "@/lib/storage/server"
import { generateId } from "@/lib/uuid"
import type { AgentOnchain, AgentRecord, AgentSpec } from "@/lib/types"

type RouteContext = {
  params: Promise<{ id: string }>
}

type AgentPatchBody = {
  spec?: AgentSpec
  duplicate?: boolean
  toggleFavorite?: boolean
  incrementRuns?: boolean
  onchain?: AgentOnchain
}

async function getId(context: RouteContext): Promise<string> {
  const { id } = await context.params
  return id
}

function duplicateRecord(record: AgentRecord): AgentRecord {
  const now = new Date().toISOString()
  return {
    ...record,
    id: generateId(),
    createdAt: now,
    updatedAt: now,
    stats: { runs: 0, lastRunAt: null },
    ui: { ...record.ui, favorite: false },
    onchain: undefined,
    lastOutputFormatUsed: undefined,
  }
}

export async function GET(_req: NextRequest, context: RouteContext) {
  const agent = await readAgent(await getId(context))
  if (!agent) {
    return NextResponse.json({ error: "not_found", detail: "Agent not found." }, { status: 404 })
  }
  return NextResponse.json(agent)
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  let body: AgentPatchBody
  try {
    body = await req.json() as AgentPatchBody
  } catch {
    return NextResponse.json(
      { error: "invalid_request", detail: "Request body must be valid JSON." },
      { status: 400 }
    )
  }

  const existing = await readAgent(await getId(context))
  if (!existing) {
    return NextResponse.json({ error: "not_found", detail: "Agent not found." }, { status: 404 })
  }

  if (body.duplicate) {
    const copy = duplicateRecord(existing)
    await writeAgent(copy)
    return NextResponse.json(copy, { status: 201 })
  }

  const now = new Date().toISOString()
  let updated = existing
  let changed = false

  if (body.spec) {
    updated = {
      ...updated,
      spec: body.spec,
      updatedAt: now,
    }
    changed = true
  }

  if (body.toggleFavorite) {
    updated = {
      ...updated,
      updatedAt: now,
      ui: {
        ...updated.ui,
        favorite: !updated.ui.favorite,
      },
    }
    changed = true
  }

  if (body.incrementRuns) {
    updated = {
      ...updated,
      updatedAt: now,
      stats: {
        runs: updated.stats.runs + 1,
        lastRunAt: now,
      },
    }
    changed = true
  }

  if (body.onchain) {
    updated = {
      ...updated,
      updatedAt: now,
      onchain: body.onchain,
    }
    changed = true
  }

  if (!changed) {
    return NextResponse.json(
      { error: "invalid_request", detail: "PATCH body did not include a supported update." },
      { status: 400 }
    )
  }

  await writeAgent(updated)
  return NextResponse.json(updated)
}

export async function DELETE(_req: NextRequest, context: RouteContext) {
  const deleted = await deleteAgent(await getId(context))
  if (!deleted) {
    return NextResponse.json({ error: "not_found", detail: "Agent not found." }, { status: 404 })
  }
  return NextResponse.json({ ok: true })
}
