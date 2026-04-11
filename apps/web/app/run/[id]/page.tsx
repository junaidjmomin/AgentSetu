"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import {
  Send, Bot, User, AlertCircle, ArrowLeft, Pencil, RotateCcw, Lock, ShieldCheck, Loader2,
} from "lucide-react"
import { useAccount, useSignMessage } from "wagmi"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Accordion } from "@/components/ui/accordion"
import { ReceiptAccordion } from "@/components/ReceiptPanel"
import { TraceAccordion } from "@/components/TracePanel"
import { WalletButton } from "@/components/WalletButton"
import { renderAnswer } from "@/lib/render"
import {
  agentNeedsToolApproval,
  AgentRecord,
  ChatMessage,
  MODELS,
  Receipt,
  RunRequest,
  TraceEvent,
  toolLabel,
} from "@/lib/types"
import { getAgent, incrementRunStats } from "@/lib/storage"

interface TokenGate {
  tokenId: number
  userAddress: string
  signature: string
  nonce: string
}

function readLocalValue(key: string): string | null {
  if (typeof window === "undefined") return null
  return window.localStorage.getItem(key)
}

function writeLocalValue(key: string, value: string | null) {
  if (typeof window === "undefined") return
  if (value) window.localStorage.setItem(key, value)
  else window.localStorage.removeItem(key)
}

export default function RunPage() {
  const params = useParams()
  const router = useRouter()
  const id = params?.id as string

  const { address, isConnected } = useAccount()
  const { signMessageAsync } = useSignMessage()

  const [agent, setAgent] = useState<AgentRecord | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputMessage, setInputMessage] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [toolApprovalGranted, setToolApprovalGranted] = useState(false)
  const [tokenGate, setTokenGate] = useState<TokenGate | null>(null)
  const [isSigning, setIsSigning] = useState(false)
  const [signError, setSignError] = useState("")
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const requiresGate = !!agent?.onchain?.tokenId
  const isAuthorized = !requiresGate || !!tokenGate
  const needsToolApproval = !!agent && agentNeedsToolApproval(agent.spec)
  const enabledToolLabels = useMemo(() => {
    if (!agent) return []
    const builtin = (agent.spec.tools ?? []).map(tool => toolLabel(tool.name))
    return agent.spec.tools_code?.trim() ? [...builtin, "Custom Python tools"] : builtin
  }, [agent])

  const sessionStorageKey = id ? `agentsetu:run:${id}:session` : ""
  const approvalStorageKey = sessionStorageKey ? `${sessionStorageKey}:approval` : ""

  useEffect(() => {
    if (!id) return
    getAgent(id).then(record => {
      if (!record) {
        setNotFound(true)
        return
      }
      setAgent(record)
    })
  }, [id])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, isLoading])

  useEffect(() => {
    if (!sessionStorageKey) return
    setSessionId(readLocalValue(sessionStorageKey))
    setToolApprovalGranted(readLocalValue(approvalStorageKey) === "1")
  }, [sessionStorageKey, approvalStorageKey])

  useEffect(() => {
    if (!sessionStorageKey) return
    writeLocalValue(sessionStorageKey, sessionId)
  }, [sessionId, sessionStorageKey])

  useEffect(() => {
    if (!approvalStorageKey) return
    writeLocalValue(approvalStorageKey, toolApprovalGranted ? "1" : null)
  }, [approvalStorageKey, toolApprovalGranted])

  const handleSignAuth = async () => {
    if (!agent?.onchain || !address) return
    setIsSigning(true)
    setSignError("")
    try {
      const tokenId = agent.onchain.tokenId
      const nonce = Date.now().toString()
      const message = `AgentSetu Run Authorization\nTokenId: ${tokenId}\nNonce: ${nonce}`
      const signature = await signMessageAsync({ message })
      setTokenGate({ tokenId, userAddress: address, signature, nonce })
    } catch (error: unknown) {
      setSignError(error instanceof Error ? error.message.split("\n")[0] : "Signing failed")
    } finally {
      setIsSigning(false)
    }
  }

  const handleSend = useCallback(async () => {
    if (!inputMessage.trim() || isLoading || !agent || !isAuthorized || (needsToolApproval && !toolApprovalGranted)) {
      return
    }

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: inputMessage.trim(),
      timestamp: new Date(),
    }

    setMessages(prev => [...prev, userMsg])
    setInputMessage("")
    setIsLoading(true)

    const startTime = Date.now()
    const activeSessionId = sessionId ?? crypto.randomUUID()
    if (!sessionId) setSessionId(activeSessionId)

    const traceStart: TraceEvent = {
      ts: new Date().toISOString(),
      event: "request_sent",
      detail: {
        agent: agent.spec.name,
        message_length: userMsg.content.length,
        model: agent.spec.model_choice,
      },
    }

    try {
      const request: RunRequest & { tokenGate?: TokenGate } = {
        spec: agent.spec,
        message: userMsg.content,
        session_id: activeSessionId,
        tool_approval: needsToolApproval ? { approved: toolApprovalGranted, scope: "session" } : undefined,
        ...(tokenGate ? { tokenGate } : {}),
      }

      const res = await fetch("/api/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      })

      const responseTimeMs = Date.now() - startTime
      const data = await res.json()

      if (!res.ok) {
        setMessages(prev => [...prev, {
          id: crypto.randomUUID(),
          role: "assistant",
          content: "",
          timestamp: new Date(),
          error: data.detail || data.error || "Unknown error",
        }])
        return
      }

      incrementRunStats(agent.id).then(updated => {
        if (updated) setAgent(updated)
      })

      const receipt: Receipt = {
        sessionId: data.session_id,
        model: MODELS.find(model => model.value === agent.spec.model_choice)?.label ?? agent.spec.model_choice,
        outputFormat: agent.spec.policy.output_format,
        responseTimeMs,
        charCount: data.answer.length,
        timestamp: new Date(),
      }

      const traceEnd: TraceEvent = {
        ts: new Date().toISOString(),
        event: "response_received",
        detail: {
          session_id: data.session_id,
          answer_length: data.answer.length,
          response_time_ms: responseTimeMs,
        },
      }

      const backendTrace = Array.isArray(data.trace) ? data.trace : []
      setMessages(prev => [...prev, {
        id: crypto.randomUUID(),
        role: "assistant",
        content: data.answer,
        timestamp: new Date(),
        receipt,
        trace: [traceStart, ...backendTrace, traceEnd],
      }])
    } catch (error) {
      setMessages(prev => [...prev, {
        id: crypto.randomUUID(),
        role: "assistant",
        content: "",
        timestamp: new Date(),
        error: error instanceof Error ? error.message : String(error),
      }])
    } finally {
      setIsLoading(false)
    }
  }, [agent, inputMessage, isAuthorized, isLoading, needsToolApproval, sessionId, tokenGate, toolApprovalGranted])

  if (notFound) {
    return (
      <div className="flex flex-col items-center justify-center h-screen gap-4 text-center" style={{ background: "#FAFAFA" }}>
        <p className="text-sm font-medium text-gray-700">Agent not found</p>
        <p className="text-xs text-gray-400">
          This agent may have been deleted, or the session was refreshed.
        </p>
        <Button size="sm" variant="outline" asChild className="border-purple-200 text-purple-700 hover:bg-purple-50">
          <Link href="/library"><ArrowLeft className="w-3.5 h-3.5 mr-1.5" /> Back to Library</Link>
        </Button>
      </div>
    )
  }

  if (!agent) {
    return (
      <div className="flex items-center justify-center h-screen" style={{ background: "#FAFAFA" }}>
        <div className="w-5 h-5 border-2 rounded-full animate-spin" style={{ borderColor: "#E9D5FF", borderTopColor: "#7C3AED" }} />
      </div>
    )
  }

  const { spec, stats } = agent

  return (
    <div className="flex flex-col h-screen overflow-hidden" style={{ background: "#FAFAFA" }}>
      <header
        className="h-14 flex items-center justify-between px-5 shrink-0"
        style={{
          background: "linear-gradient(135deg, #4C1D95 0%, #7C3AED 60%, #A855F7 100%)",
          borderBottom: "1px solid rgba(139,92,246,0.3)",
        }}
      >
        <div className="flex items-center gap-3">
          <Link
            href="/library"
            className="flex items-center gap-1.5 text-xs text-purple-200 hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Library
          </Link>
          <span className="text-purple-300">/</span>
          <span className="text-sm font-semibold text-white truncate max-w-[200px]">{spec.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="text-xs hidden sm:flex bg-purple-900/30 text-purple-200 border-purple-400/30">
            {spec.model_choice.split("/").pop()}
          </Badge>
          {enabledToolLabels.length > 0 && (
            <Badge variant="outline" className="text-xs hidden sm:flex text-purple-200 border-purple-400/30">
              {enabledToolLabels.length} tools
            </Badge>
          )}
          {agent.onchain && (
            <Badge variant="outline" className="text-xs hidden sm:flex gap-1 text-purple-200 border-purple-400/30">
              <Lock className="w-2.5 h-2.5" /> Token #{agent.onchain.tokenId}
            </Badge>
          )}
          <span className="text-xs text-purple-300 hidden sm:block">{stats.runs} run{stats.runs !== 1 ? "s" : ""}</span>
          {messages.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setMessages([])
                setSessionId(null)
                setToolApprovalGranted(false)
              }}
              title="Clear chat"
              className="text-purple-200 hover:text-white hover:bg-purple-800/30"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push(`/builder?id=${agent.id}`)}
            className="border-purple-400/30 text-purple-200 hover:bg-purple-800/30 hover:text-white"
          >
            <Pencil className="w-3.5 h-3.5 mr-1.5" /> Edit
          </Button>
          <WalletButton />
        </div>
      </header>

      {spec.description && (
        <div className="px-5 py-2 shrink-0" style={{ background: "#F3E8FF", borderBottom: "1px solid #E9D5FF" }}>
          <p className="text-xs line-clamp-1" style={{ color: "#7C3AED" }}>{spec.description}</p>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5" style={{ background: "#FFFFFF" }}>
        {messages.length === 0 && !isLoading && (
          <div className="flex flex-col items-center justify-center h-full text-center gap-3 py-16">
            <div className="w-12 h-12 rounded-full flex items-center justify-center" style={{ background: "#F3E8FF" }}>
              <Bot className="w-5 h-5" style={{ color: "#7C3AED" }} />
            </div>
            <div>
              <p className="text-sm font-medium text-gray-700">{spec.name} is ready</p>
              <p className="text-xs text-gray-400 mt-1">Send a message to start the conversation.</p>
            </div>
          </div>
        )}

        {messages.map(msg => (
          <MessageBubble key={msg.id} msg={msg} outputFormat={spec.policy.output_format} />
        ))}

        {isLoading && <TypingIndicator />}
        <div ref={messagesEndRef} />
      </div>

      {requiresGate && !isAuthorized && (
        <div className="px-5 py-3 shrink-0" style={{ borderTop: "1px solid #E9D5FF", background: "#F3E8FF" }}>
          <div className="flex items-center justify-between max-w-4xl mx-auto gap-3">
            <div className="flex items-center gap-2 text-xs" style={{ color: "#7C3AED" }}>
              <Lock className="w-3.5 h-3.5 shrink-0" />
              This agent is token-gated. Sign to verify ownership before running.
            </div>
            <div className="flex items-center gap-2">
              {!isConnected && <WalletButton />}
              {isConnected && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleSignAuth}
                  disabled={isSigning}
                  className="text-xs h-7 border-purple-300 text-purple-700 hover:bg-purple-100"
                >
                  {isSigning
                    ? <><Loader2 className="w-3 h-3 mr-1.5 animate-spin" /> Signing...</>
                    : <><ShieldCheck className="w-3 h-3 mr-1.5" /> Sign & Authorize</>}
                </Button>
              )}
            </div>
          </div>
          {signError && <p className="text-xs text-red-500 mt-1 max-w-4xl mx-auto">{signError}</p>}
        </div>
      )}

      {requiresGate && isAuthorized && (
        <div className="px-5 py-1.5 shrink-0" style={{ borderTop: "1px solid #DDD6FE", background: "#F3E8FF" }}>
          <p className="text-xs flex items-center gap-1.5 max-w-4xl mx-auto" style={{ color: "#7C3AED" }}>
            <ShieldCheck className="w-3 h-3" /> Ownership verified for this session.
          </p>
        </div>
      )}

      {needsToolApproval && !toolApprovalGranted && (
        <div className="px-5 py-3 shrink-0" style={{ borderTop: "1px solid #FDE68A", background: "#FFFBEB" }}>
          <div className="flex items-center gap-3 max-w-4xl mx-auto">
            <div className="min-w-0 flex-1 text-xs text-amber-800">
              Approve tool access before this agent can use web, API, blockchain, or custom tools.
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setToolApprovalGranted(true)}
              className="shrink-0 text-xs h-7 border-amber-300 text-amber-800 hover:bg-amber-100"
            >
              Approve
            </Button>
          </div>
        </div>
      )}

      <div className="px-5 py-4 shrink-0" style={{ borderTop: "1px solid #EDE9FE", background: "#FAFAFA" }}>
        <div className="flex gap-2 max-w-4xl mx-auto">
          <Textarea
            placeholder={
              !isAuthorized
                ? "Sign to authorize before sending..."
                : needsToolApproval && !toolApprovalGranted
                  ? "Approve tool access before sending..."
                  : "Send a message..."
            }
            value={inputMessage}
            onChange={e => setInputMessage(e.target.value)}
            onKeyDown={e => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault()
                handleSend()
              }
            }}
            rows={2}
            className="resize-none flex-1 focus:border-purple-400 focus:ring-purple-400"
            disabled={isLoading || !isAuthorized || (needsToolApproval && !toolApprovalGranted)}
          />
          <Button
            onClick={handleSend}
            disabled={isLoading || !inputMessage.trim() || !isAuthorized || (needsToolApproval && !toolApprovalGranted)}
            className="self-end h-9 w-9 p-0 text-white"
            style={{ background: "#7C3AED" }}
            size="icon"
          >
            <Send className="w-4 h-4" />
          </Button>
        </div>
        <p className="text-xs text-gray-400 mt-1.5 text-center">Enter to send · Shift+Enter for new line</p>
      </div>
    </div>
  )
}

function MessageBubble({ msg, outputFormat }: { msg: ChatMessage; outputFormat: string }) {
  const isUser = msg.role === "user"

  return (
    <div className={`flex gap-3 animate-fade-slide-up ${isUser ? "flex-row-reverse" : "flex-row"}`}>
      <div
        className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
        style={isUser
          ? { background: "#4C1D95" }
          : { background: "#F3E8FF", border: "1px solid #E9D5FF" }
        }
      >
        {isUser
          ? <User className="w-3.5 h-3.5 text-white" />
          : <Bot className="w-3.5 h-3.5" style={{ color: "#7C3AED" }} />
        }
      </div>

      <div className={`max-w-[80%] space-y-2 ${isUser ? "items-end" : "items-start"} flex flex-col`}>
        <div
          className="rounded-2xl px-4 py-3"
          style={isUser
            ? { background: "#4C1D95", color: "#FFFFFF", borderTopRightRadius: "4px" }
            : { background: "#F3E8FF", border: "1px solid #E9D5FF", borderTopLeftRadius: "4px" }
          }
        >
          {msg.error ? (
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <p className="text-sm text-red-600">{msg.error}</p>
            </div>
          ) : isUser ? (
            <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
          ) : (
            renderAnswer(msg.content, outputFormat)
          )}
        </div>

        {!isUser && !msg.error && (msg.receipt || msg.trace) && (
          <div className="w-full rounded-lg overflow-hidden bg-white" style={{ border: "1px solid #E9D5FF" }}>
            <Accordion type="multiple">
              {msg.receipt && <ReceiptAccordion receipt={msg.receipt} />}
              {msg.trace && msg.trace.length > 0 && <TraceAccordion trace={msg.trace} />}
            </Accordion>
          </div>
        )}

        <span className="text-xs text-gray-400 px-1">
          {msg.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </span>
      </div>
    </div>
  )
}

function TypingIndicator() {
  return (
    <div className="flex gap-3 animate-fade-slide-up">
      <div className="w-7 h-7 rounded-full flex items-center justify-center shrink-0" style={{ background: "#F3E8FF", border: "1px solid #E9D5FF" }}>
        <Bot className="w-3.5 h-3.5" style={{ color: "#7C3AED" }} />
      </div>
      <div className="rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-1.5" style={{ background: "#F3E8FF", border: "1px solid #E9D5FF" }}>
        <span className="w-1.5 h-1.5 rounded-full animate-dot-1" style={{ background: "#A855F7" }} />
        <span className="w-1.5 h-1.5 rounded-full animate-dot-2" style={{ background: "#A855F7" }} />
        <span className="w-1.5 h-1.5 rounded-full animate-dot-3" style={{ background: "#A855F7" }} />
      </div>
    </div>
  )
}
