import { mkdir, readFile, writeFile } from "fs/promises"
import path from "path"
import type { AgentRecord } from "@/lib/types"

const DATA_DIR = path.join(process.cwd(), ".data")
const DATA_FILE = path.join(DATA_DIR, "agents.json")

async function readAllAgents(): Promise<AgentRecord[]> {
  try {
    const raw = await readFile(DATA_FILE, "utf8")
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed as AgentRecord[] : []
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error
      ? String((error as { code?: unknown }).code)
      : ""

    if (code === "ENOENT") {
      await mkdir(DATA_DIR, { recursive: true })
      await writeFile(DATA_FILE, "[]\n", "utf8")
    }

    return []
  }
}

async function writeAllAgents(agents: AgentRecord[]): Promise<void> {
  await mkdir(DATA_DIR, { recursive: true })
  await writeFile(DATA_FILE, `${JSON.stringify(agents, null, 2)}\n`, "utf8")
}

export async function readAgents(): Promise<AgentRecord[]> {
  return readAllAgents()
}

export async function readAgent(id: string): Promise<AgentRecord | null> {
  const agents = await readAllAgents()
  return agents.find(agent => agent.id === id) ?? null
}

export async function writeAgent(agent: AgentRecord): Promise<void> {
  const agents = await readAllAgents()
  const nextAgents = agents.filter(existing => existing.id !== agent.id)
  nextAgents.push(agent)
  await writeAllAgents(nextAgents)
}

export async function deleteAgentLocal(id: string): Promise<boolean> {
  const agents = await readAllAgents()
  const nextAgents = agents.filter(agent => agent.id !== id)

  if (nextAgents.length === agents.length) {
    return false
  }

  await writeAllAgents(nextAgents)
  return true
}
