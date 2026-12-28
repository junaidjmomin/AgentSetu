"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Plus, Search, SlidersHorizontal, Star, Upload, Bot, Cpu, Store } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Badge } from "@/components/ui/badge"
import { AgentCard } from "@/components/AgentCard"
import { ConfirmDialog } from "@/components/ConfirmDialog"
import { ImportDialog } from "@/components/ImportDialog"
import { ApproveAndListDialog } from "@/components/ApproveAndListDialog"
import { WalletButton } from "@/components/WalletButton"
import { AgentRecord } from "@/lib/types"
import {
  deleteAgent, duplicateAgent, listAgents, toggleFavorite,
} from "@/lib/storage"
import { getContracts } from "@/lib/contracts"

type SortKey = "recent" | "name" | "runs"

function exportAgent(agent: AgentRecord) {
  const json = JSON.stringify(agent, null, 2)
  const blob = new Blob([json], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `${agent.spec.name.replace(/\s+/g, "-").toLowerCase()}-agent.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function LibraryPage() {
  const router = useRouter()
  const contracts = useMemo(() => getContracts(), [])
  const [agents, setAgents] = useState<AgentRecord[]>([])
  const [search, setSearch] = useState("")
  const [favOnly, setFavOnly] = useState(false)
  const [sort, setSort] = useState<SortKey>("recent")
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const [listAgentId, setListAgentId] = useState<string | null>(null)

  const reload = useCallback(async () => setAgents(await listAgents()), [])
  useEffect(() => {
    let active = true
    listAgents().then((items) => { if (active) setAgents(items) })
    return () => { active = false }
  }, [])

  const filtered = useMemo(() => {
    let list = agents
    if (favOnly) list = list.filter(a => a.ui.favorite)
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(a =>
        a.spec.name.toLowerCase().includes(q) ||
        a.spec.description.toLowerCase().includes(q) ||
        a.spec.tags.some(t => t.toLowerCase().includes(q))
      )
    }
    return [...list].sort((a, b) => {
      if (sort === "name") return a.spec.name.localeCompare(b.spec.name)
      if (sort === "runs") return b.stats.runs - a.stats.runs
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    })
  }, [agents, favOnly, search, sort])

  const handleDelete = async () => {
    if (!deleteId) return
    await deleteAgent(deleteId)
    setDeleteId(null)
    reload()
  }

  const handleDuplicate = async (id: string) => {
    await duplicateAgent(id)
    reload()
  }

  const handleToggleFavorite = async (id: string) => {
    await toggleFavorite(id)
    reload()
  }

  return (
    <div className="flex flex-col h-screen overflow-hidden" style={{ background: "#FAFAFA" }}>
      {/* Header */}
      <header
        className="h-14 flex items-center justify-between px-6 shrink-0"
        style={{
          background: "linear-gradient(135deg, #4C1D95 0%, #7C3AED 60%, #A855F7 100%)",
          borderBottom: "1px solid rgba(139,92,246,0.3)",
        }}
      >
        <Link href="/" className="font-semibold text-white tracking-tight hover:text-purple-200 transition-colors">
          AgentSetu
        </Link>
        <nav className="flex items-center gap-4 text-sm">
          <Link href="/library" className="text-white font-medium">Library</Link>
          <Link href="/builder" className="text-purple-200 hover:text-white transition-colors">Builder</Link>
          <Link href="/marketplace" className="text-purple-200 hover:text-white transition-colors">Marketplace</Link>
        </nav>
        <WalletButton />
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="max-w-6xl mx-auto px-6 py-8">

          {/* Page header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-xl font-semibold" style={{ color: "#4C1D95" }}>Agent Library</h1>
              <p className="text-sm text-gray-500 mt-0.5">{agents.length} saved agent{agents.length !== 1 ? "s" : ""}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setImportOpen(true)} className="border-purple-200 text-purple-700 hover:bg-purple-50">
                <Upload className="w-3.5 h-3.5 mr-1.5" /> Import
              </Button>
              <Button variant="outline" size="sm" asChild className="border-purple-200 text-purple-700 hover:bg-purple-50">
                <Link href="/mint"><Cpu className="w-3.5 h-3.5 mr-1.5" /> Mint NFT</Link>
              </Button>
              <Button size="sm" className="text-white" style={{ background: "#7C3AED" }} asChild>
                <Link href="/builder">
                  <Plus className="w-3.5 h-3.5 mr-1.5" /> New Agent
                </Link>
              </Button>
            </div>
          </div>

          {/* Filters bar */}
          <div className="flex items-center gap-3 mb-6">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
              <Input
                placeholder="Search by name, description, or tag…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="pl-8 h-8 text-sm focus:border-purple-400 focus:ring-purple-400"
              />
            </div>

            <button
              onClick={() => setFavOnly(v => !v)}
              className={`flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-md border transition-colors ${
                favOnly
                  ? "text-white border-purple-700"
                  : "bg-white text-gray-600 border-gray-200 hover:border-purple-400"
              }`}
              style={favOnly ? { background: "#7C3AED" } : undefined}
            >
              <Star className="w-3 h-3" /> Favorites
            </button>

            <div className="flex items-center gap-1.5 text-xs text-gray-500">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <Select value={sort} onValueChange={v => setSort(v as SortKey)}>
                <SelectTrigger className="h-8 w-32 text-xs border-gray-200">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="recent">Most recent</SelectItem>
                  <SelectItem value="name">Name A–Z</SelectItem>
                  <SelectItem value="runs">Most runs</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Separator className="mb-6" style={{ background: "#EDE9FE" }} />

          {/* Grid */}
          {filtered.length === 0 ? (
            <EmptyState hasSearch={!!search || favOnly} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filtered.map(agent => (
                <div key={agent.id} className="relative">
                  <AgentCard
                    agent={agent}
                    onOpen={() => router.push(`/builder?id=${agent.id}`)}
                    onRun={() => router.push(`/run/${agent.id}`)}
                    onDuplicate={() => handleDuplicate(agent.id)}
                    onDelete={() => setDeleteId(agent.id)}
                    onExport={() => exportAgent(agent)}
                    onToggleFavorite={() => handleToggleFavorite(agent.id)}
                  />
                  {/* Onchain badges & actions */}
                  <div className="px-3 pb-3 -mt-1 flex items-center gap-2 flex-wrap">
                    {agent.onchain ? (
                      <>
                        <Badge variant="secondary" className="text-xs gap-1 shrink-0 bg-purple-100 text-purple-700">
                          <Cpu className="w-2.5 h-2.5" /> Token #{agent.onchain.tokenId}
                        </Badge>
                        {contracts && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 text-xs px-2 gap-1 shrink-0 border-purple-200 text-purple-700 hover:bg-purple-50"
                            onClick={() => setListAgentId(agent.id)}
                          >
                            <Store className="w-3 h-3" /> List
                          </Button>
                        )}
                      </>
                    ) : (
                      contracts && (
                        <Link href="/mint" className="text-xs text-purple-500 hover:text-purple-700 transition-colors">
                          Mint NFT →
                        </Link>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Delete confirm */}
      <ConfirmDialog
        open={!!deleteId}
        title="Delete agent"
        description={`Are you sure you want to delete "${agents.find(a => a.id === deleteId)?.spec.name}"? This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteId(null)}
      />

      {/* Import dialog */}
      <ImportDialog
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImported={() => { reload(); setImportOpen(false) }}
      />

      {/* Approve + List dialog */}
      {contracts && listAgentId && (() => {
        const agent = agents.find(a => a.id === listAgentId)
        if (!agent?.onchain) return null
        return (
          <ApproveAndListDialog
            open={true}
            onClose={() => setListAgentId(null)}
            onSuccess={() => { setListAgentId(null); router.push("/marketplace") }}
            tokenId={agent.onchain.tokenId}
            brainAddress={contracts.agentBrain}
            marketplaceAddress={contracts.marketplace}
            chainId={contracts.chainId}
            agentName={agent.spec.name || "Unnamed Agent"}
          />
        )
      })()}
    </div>
  )
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyState({ hasSearch }: { hasSearch: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center gap-4">
      <div className="w-14 h-14 rounded-full flex items-center justify-center" style={{ background: "#F3E8FF" }}>
        <Bot className="w-6 h-6" style={{ color: "#7C3AED" }} />
      </div>
      {hasSearch ? (
        <>
          <p className="text-sm font-medium text-gray-700">No agents match your search</p>
          <p className="text-xs text-gray-400">Try different keywords or remove the filter.</p>
        </>
      ) : (
        <>
          <p className="text-sm font-medium text-gray-700">No agents saved yet</p>
          <p className="text-xs text-gray-400">Create your first agent in the Builder.</p>
          <Button size="sm" className="mt-2 text-white" style={{ background: "#7C3AED" }} asChild>
            <Link href="/builder"><Plus className="w-3.5 h-3.5 mr-1.5" /> New Agent</Link>
          </Button>
        </>
      )}
    </div>
  )
}
