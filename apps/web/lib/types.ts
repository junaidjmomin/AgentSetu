export interface PolicyToggles {
  ask_clarifying_questions: boolean
  refuse_to_guess: boolean
  output_format: "plain" | "bullets" | "json"
  max_output_tokens?: number
  temperature?: number
  require_tool_approval?: boolean
}

export type BuiltinToolName =
  | "search_saved_agents"
  | "read_saved_agent"
  | "search_web"
  | "fetch_url"
  | "http_request"
  | "submit_google_form_browser"
  | "get_native_balance"
  | "get_token_owner"
  | "get_hn_top_stories"

export interface AgentTool {
  name: BuiltinToolName
  require_confirmation?: boolean
}

export interface AgentSpec {
  name: string
  description: string
  tags: string[]
  prompt: string
  policy: PolicyToggles
  model_choice: string
  tools?: AgentTool[]
  tools_code?: string
}

export interface ToolApproval {
  approved: boolean
  scope?: "run" | "session"
}

export interface RunRequest {
  spec: AgentSpec
  message: string
  session_id?: string
  tool_approval?: ToolApproval
}

export interface RunResponse {
  answer: string
  session_id: string
  trace?: TraceEvent[]
}

export interface ApiError {
  error: string
  detail: string
}

export interface TraceEvent {
  ts: string
  event: string
  detail: Record<string, unknown>
}

export interface Receipt {
  sessionId: string
  model: string
  outputFormat: string
  responseTimeMs: number
  charCount: number
  timestamp: Date
}

export interface ChatMessage {
  id: string
  role: "user" | "assistant"
  content: string
  timestamp: Date
  error?: string
  receipt?: Receipt
  trace?: TraceEvent[]
}

export const DEFAULT_MAX_OUTPUT_TOKENS = 2048
export const DEFAULT_MODEL = "openai/qwen/qwen-2.5-7b-instruct"
export const DEFAULT_MODEL_LABEL = "Qwen 2.5 7B (0G)"

export const MODELS = [
  { value: "openai/qwen/qwen-2.5-7b-instruct", label: "Qwen 2.5 7B (0G)" },
]

export const AVAILABLE_TOOLS: Array<{
  name: BuiltinToolName
  label: string
  category: "workspace" | "web" | "api" | "browser" | "blockchain"
  description: string
  requiresApproval: boolean
}> = [
  {
    name: "search_saved_agents",
    label: "Search saved agents",
    category: "workspace",
    description: "Find matching agents from the local library by name, tags, or description.",
    requiresApproval: false,
  },
  {
    name: "read_saved_agent",
    label: "Read saved agent",
    category: "workspace",
    description: "Load one saved agent record with its spec, stats, and on-chain metadata.",
    requiresApproval: false,
  },
  {
    name: "search_web",
    label: "Search the web",
    category: "web",
    description: "Look up public web results for current facts before answering.",
    requiresApproval: true,
  },
  {
    name: "fetch_url",
    label: "Fetch a webpage",
    category: "web",
    description: "Read and summarize the contents of a specific URL.",
    requiresApproval: true,
  },
  {
    name: "http_request",
    label: "Call an API",
    category: "api",
    description: "Send HTTP requests to external APIs for task execution.",
    requiresApproval: true,
  },
  {
    name: "submit_google_form_browser",
    label: "Submit Google Form in browser",
    category: "browser",
    description: "Use a real persistent browser profile to fill and submit a Google Form, including forms that need Google sign-in.",
    requiresApproval: true,
  },
  {
    name: "get_native_balance",
    label: "Read wallet balance",
    category: "blockchain",
    description: "Check the native token balance of a wallet on the active chain.",
    requiresApproval: true,
  },
  {
    name: "get_token_owner",
    label: "Read token owner",
    category: "blockchain",
    description: "Check who owns an Agent NFT token on the configured chain.",
    requiresApproval: true,
  },
  {
    name: "get_hn_top_stories",
    label: "Hacker News top stories",
    category: "web",
    description: "Fetch live top stories from Hacker News right now.",
    requiresApproval: true,
  },
]

export const DEFAULT_POLICY: PolicyToggles = {
  ask_clarifying_questions: false,
  refuse_to_guess: false,
  output_format: "plain",
  max_output_tokens: DEFAULT_MAX_OUTPUT_TOKENS,
  temperature: undefined,
  require_tool_approval: false,
}

export const DEFAULT_SPEC: AgentSpec = {
  name: "",
  description: "",
  tags: [],
  prompt: "",
  policy: DEFAULT_POLICY,
  model_choice: DEFAULT_MODEL,
  tools: [],
  tools_code: "",
}

export interface AgentOnchain {
  tokenId: number
  chainId: number
  agentBrainAddress: string
}

export interface AgentRecord {
  id: string
  createdAt: string
  updatedAt: string
  spec: AgentSpec
  stats: {
    runs: number
    lastRunAt: string | null
  }
  ui: {
    favorite: boolean
    colorTag: "none" | "gray" | "black"
  }
  lastOutputFormatUsed?: string
  onchain?: AgentOnchain
}

export function toolMeta(name: BuiltinToolName) {
  return AVAILABLE_TOOLS.find(tool => tool.name === name)
}

export function toolLabel(name: BuiltinToolName): string {
  return toolMeta(name)?.label ?? name
}

export function agentNeedsToolApproval(spec: AgentSpec): boolean {
  if (!spec.policy.require_tool_approval) return false
  const builtinNeedsApproval = (spec.tools ?? []).some(tool => (
    tool.require_confirmation ?? toolMeta(tool.name)?.requiresApproval ?? false
  ))
  const customToolsNeedApproval = Boolean(spec.tools_code?.trim())
  return builtinNeedsApproval || customToolsNeedApproval
}
