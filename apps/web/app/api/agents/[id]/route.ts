import { NextRequest, NextResponse } from "next/server"
import { readAgent, writeAgent, deleteAgentRedis } from "@/lib/storage/redis"
import { generateId } from "@/lib/uuid"
import type { AgentOnchain, AgentRecord, AgentSpec } from "@/lib/types"

type RouteCtx = { params: Promise<{ id: string }> }

export async function GET(_req: NextRequest, ctx: RouteCtx) {
  const { id } = await ctx.params
  const agent = await readAgent(id)
  if (!agent) {
    return NextResponse.json({ error: "not_found", detail: "Agent not found." }, { status: 404 })
  }
  return NextResponse.json(agent)
}

/** DELETE returns JSON so client apiFetch can parse the body. */
export async function DELETE(_req: NextRequest, ctx: RouteCtx) {
  const { id } = await ctx.params
  const existed = await deleteAgentRedis(id)
  if (!existed) {
    return NextResponse.json({ error: "not_found", detail: "Agent not found." }, { status: 404 })
  }
  return NextResponse.json({ ok: true })
}

export async function PATCH(req: NextRequest, ctx: RouteCtx) {
  const { id } = await ctx.params
  const existing = await readAgent(id)
  if (!existing) {
    return NextResponse.json({ error: "not_found", detail: "Agent not found." }, { status: 404 })
  }

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return NextResponse.json({ error: "invalid_request", detail: "Request body must be valid JSON." }, { status: 400 })
  }

  const now = new Date().toISOString()

  if (body.duplicate === true) {
    const dup: AgentRecord = {
      id: generateId(),
      createdAt: now,
      updatedAt: now,
      spec: existing.spec,
      stats: { runs: 0, lastRunAt: null },
      ui: { favorite: false, colorTag: existing.ui.colorTag },
    }
    await writeAgent(dup)
    return NextResponse.json(dup)
  }

  if (body.toggleFavorite === true) {
    const updated: AgentRecord = {
      ...existing,
      updatedAt: now,
      ui: { ...existing.ui, favorite: !existing.ui.favorite },
    }
    await writeAgent(updated)
    return NextResponse.json(updated)
  }

  if (body.incrementRuns === true) {
    const updated: AgentRecord = {
      ...existing,
      updatedAt: now,
      stats: {
        runs: existing.stats.runs + 1,
        lastRunAt: now,
      },
    }
    await writeAgent(updated)
    return NextResponse.json(updated)
  }

  if (body.onchain && typeof body.onchain === "object") {
    const on = body.onchain as Record<string, unknown>
    const onchain: AgentOnchain = {
      tokenId: Number(on.tokenId),
      chainId: Number(on.chainId),
      agentBrainAddress: String(on.agentBrainAddress ?? ""),
    }
    const updated: AgentRecord = {
      ...existing,
      updatedAt: now,
      onchain,
    }
    await writeAgent(updated)
    return NextResponse.json(updated)
  }

  if (body.spec) {
    const updated: AgentRecord = {
      ...existing,
      updatedAt: now,
      spec: body.spec as AgentSpec,
    }
    await writeAgent(updated)
    return NextResponse.json(updated)
  }

  return NextResponse.json({ error: "invalid_request", detail: "No recognized patch operation." }, { status: 400 })
}
