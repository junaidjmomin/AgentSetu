import type { AgentRecord } from "@/lib/types"

type StorageBackend = {
  readAgents: () => Promise<AgentRecord[]>
  readAgent: (id: string) => Promise<AgentRecord | null>
  writeAgent: (agent: AgentRecord) => Promise<void>
  deleteAgent: (id: string) => Promise<boolean>
}

function hasRedisConfig(): boolean {
  return Boolean(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN)
}

function hasBlobConfig(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN)
}

async function getStorageBackend(): Promise<StorageBackend> {
  if (hasRedisConfig()) {
    const redis = await import("./redis")
    return {
      readAgents: redis.readAgents,
      readAgent: redis.readAgent,
      writeAgent: redis.writeAgent,
      deleteAgent: redis.deleteAgentRedis,
    }
  }

  if (hasBlobConfig()) {
    const blob = await import("./blob-server")
    return {
      readAgents: blob.readAgents,
      readAgent: blob.readAgent,
      writeAgent: blob.writeAgent,
      deleteAgent: blob.deleteAgentBlob,
    }
  }

  const local = await import("./local-server")
  return {
    readAgents: local.readAgents,
    readAgent: local.readAgent,
    writeAgent: local.writeAgent,
    deleteAgent: local.deleteAgentLocal,
  }
}

export async function readAgents(): Promise<AgentRecord[]> {
  return (await getStorageBackend()).readAgents()
}

export async function readAgent(id: string): Promise<AgentRecord | null> {
  return (await getStorageBackend()).readAgent(id)
}

export async function writeAgent(agent: AgentRecord): Promise<void> {
  await (await getStorageBackend()).writeAgent(agent)
}

export async function deleteAgent(id: string): Promise<boolean> {
  return (await getStorageBackend()).deleteAgent(id)
}
