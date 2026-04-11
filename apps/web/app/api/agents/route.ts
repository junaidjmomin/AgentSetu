import { NextRequest, NextResponse } from "next/server"
import { readAgents, writeAgent } from "@/lib/storage/server"
import { generateId } from "@/lib/uuid"
import type { AgentRecord, AgentSpec } from "@/lib/types"

export async function GET() {
  const agents = await readAgents()
  return NextResponse.json(agents)
}

export async function POST(req: NextRequest) {
  let body: { spec?: AgentSpec }
  try {
    body = await req.json() as { spec?: AgentSpec }
  } catch {
    return NextResponse.json(
      { error: "invalid_request", detail: "Request body must be valid JSON." },
      { status: 400 }
    )
  }

  if (!body.spec) {
    return NextResponse.json(
      { error: "invalid_request", detail: "Request body must include a spec." },
      { status: 400 }
    )
  }

  const now = new Date().toISOString()
  const record: AgentRecord = {
    id: generateId(),
    createdAt: now,
    updatedAt: now,
    spec: body.spec,
    stats: { runs: 0, lastRunAt: null },
    ui: { favorite: false, colorTag: "none" },
  }

  await writeAgent(record)
  return NextResponse.json(record, { status: 201 })
}
