"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { usePublicClient } from "wagmi"
import { parseAbiItem } from "viem"
import { ArrowLeft, Loader2, Store } from "lucide-react"
import { Button } from "@/components/ui/button"
import { WalletButton } from "@/components/WalletButton"
import { ListingCard, type ListingDisplay } from "@/components/ListingCard"
import { BRAIN_ABI, MARKETPLACE_ABI, getContracts } from "@/lib/contracts"
import { APP_CHAIN_ID, CHAIN_NAMES } from "@/lib/web3"

export default function MarketplacePage() {
  const contracts = useMemo(() => getContracts(), [])
  const publicClient = usePublicClient({ chainId: contracts?.chainId ?? APP_CHAIN_ID })

  const [listings, setListings] = useState<ListingDisplay[]>([])
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")
  const retryRef = React.useRef(0)

  const fetchListings = useCallback(async (isRetry = false) => {
    if (!contracts) return
    if (!publicClient) {
      setErrorMsg(`Could not create a public client for ${CHAIN_NAMES[contracts.chainId] ?? `chain ${contracts.chainId}`}.`)
      return
    }
    if (!isRetry) { retryRef.current = 0 }
    setLoading(true)
    setErrorMsg("")

    try {
      const mktAddr = contracts.marketplace
      const brainAddr = contracts.agentBrain

      // Use a safe fromBlock for testnets to avoid "RPC Request failed: block range too large" limits.
      let fromBlock = 0n
      if (contracts.chainId !== 31337) {
        try {
          const currentBlock = await publicClient.getBlockNumber()
          // Fetch logs from the last ~40,000 blocks (approx 5-6 days) to stay well within 50k RPC limits
          if (currentBlock > 40000n) {
            fromBlock = currentBlock - 40000n
            // Ensure we don't go before our known deployment block on Sepolia
            if (contracts.chainId === 11155111 && fromBlock < 10630000n) {
              fromBlock = 10630000n
            }
          }
        } catch (e) {
          console.warn("Could not fetch block number for fromBlock limitation:", e)
        }
      }

      // Fetch all event types in parallel
      const [listedLogs, finalizedLogs, cancelledLogs] = await Promise.all([
        publicClient.getLogs({
          address: mktAddr,
          event: parseAbiItem("event Listed(uint256 indexed tokenId, address indexed seller, uint256 minBid)"),
          fromBlock, toBlock: "latest",
        }),
        publicClient.getLogs({
          address: mktAddr,
          event: parseAbiItem("event SaleFinalized(uint256 indexed tokenId, address indexed seller, address indexed buyer, uint256 amount)"),
          fromBlock, toBlock: "latest",
        }),
        publicClient.getLogs({
          address: mktAddr,
          event: parseAbiItem("event ListingCancelled(uint256 indexed tokenId, address indexed seller)"),
          fromBlock, toBlock: "latest",
        }),
      ])

      // Compute active token IDs: listed minus (finalized ∪ cancelled)
      const resolvedIds = new Set([
        ...finalizedLogs.map(l => l.args.tokenId!.toString()),
        ...cancelledLogs.map(l => l.args.tokenId!.toString()),
      ])

      // Deduplicate (keep last occurrence per tokenId for re-listed tokens)
      const seen = new Set<string>()
      const activeTokenIds: bigint[] = []
      for (const log of [...listedLogs].reverse()) {
        const id = log.args.tokenId!.toString()
        if (!resolvedIds.has(id) && !seen.has(id)) {
          seen.add(id)
          activeTokenIds.unshift(log.args.tokenId!)
        }
      }

      // Read state for each active tokenId
      const displayListings = await Promise.all(
        activeTokenIds.map(async (tokenId) => {
          const [listing, highestBid, meta] = await Promise.all([
            publicClient.readContract({
              address: mktAddr, abi: MARKETPLACE_ABI, functionName: "listings", args: [tokenId],
            }),
            publicClient.readContract({
              address: mktAddr, abi: MARKETPLACE_ABI, functionName: "highestBids", args: [tokenId],
            }),
            publicClient.readContract({
              address: brainAddr, abi: BRAIN_ABI, functionName: "getMeta", args: [tokenId],
            }),
          ])

          const listArr = listing as unknown as [string, bigint, boolean]
          const bidArr = highestBid as unknown as [string, bigint]
          const metaArr = meta as unknown as [string, string, string, string, string, bigint]

          return {
            tokenId,
            seller: listArr[0],
            minBid: listArr[1],
            active: listArr[2],
            highestBidder: bidArr[0],
            highestBidAmount: bidArr[1],
            name: metaArr[1],
            description: metaArr[2],
            tags: metaArr[3],
            creator: metaArr[0],
          } satisfies ListingDisplay
        })
      )

      setListings(displayListings.filter(l => l.active))
    } catch (e: unknown) {
      const detail = e instanceof Error ? e.message.split("\n")[0] : "Failed to load listings"
      const isNetworkError = detail === "HTTP request failed." || detail.includes("fetch") || detail.includes("network")
      // Auto-retry up to 3 times (with increasing delay) before surfacing the error
      if (isNetworkError && retryRef.current < 3) {
        retryRef.current += 1
        const delay = retryRef.current * 1500
        setTimeout(() => fetchListings(true), delay)
        return // keep loading spinner, don't show error yet
      }
      const chainLabel = CHAIN_NAMES[contracts.chainId] ?? `chain ${contracts.chainId}`
      setErrorMsg(
        isNetworkError
          ? `Could not reach the RPC for ${chainLabel} after ${retryRef.current + 1} attempts. Check your network connection.`
          : detail
      )
    } finally {
      setLoading(false)
    }
  }, [publicClient, contracts])

  useEffect(() => { fetchListings() }, [fetchListings])

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "#FAFAFA" }}>
      {/* Header */}
      <header
        className="h-14 flex items-center justify-between px-6 shrink-0"
        style={{
          background: "linear-gradient(135deg, #4C1D95 0%, #7C3AED 60%, #A855F7 100%)",
          borderBottom: "1px solid rgba(139,92,246,0.3)",
        }}
      >
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-1.5 text-xs text-purple-200 hover:text-white transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" /> Home
          </Link>
          <span className="text-purple-300">/</span>
          <span className="text-sm font-semibold text-white">Marketplace</span>
        </div>
        <WalletButton />
      </header>

      <div className="flex-1 max-w-5xl mx-auto w-full px-6 py-8">
        {/* Page header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-semibold" style={{ color: "#4C1D95" }}>Agent Marketplace</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              {loading ? "Loading listings…" : `${listings.length} active listing${listings.length !== 1 ? "s" : ""}`}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => { void fetchListings() }} disabled={loading} className="border-purple-200 text-purple-700 hover:bg-purple-50">
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Refresh"}
          </Button>
        </div>

        {/* Not deployed */}
        {!contracts && (
          <div className="rounded-md px-4 py-3 text-xs" style={{ border: "1px solid #E9D5FF", background: "#F3E8FF", color: "#7C3AED" }}>
            Contracts not deployed. Run <code className="font-mono">scripts/deploy.ts</code> then restart.
          </div>
        )}

        {/* Error */}
        {errorMsg && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-600">
            {errorMsg}
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="flex items-center justify-center py-24 gap-2 text-sm" style={{ color: "#7C3AED" }}>
            <Loader2 className="w-5 h-5 animate-spin" /> Loading listings…
          </div>
        )}

        {/* Empty */}
        {!loading && !errorMsg && contracts && listings.length === 0 && (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
            <div className="w-14 h-14 rounded-full flex items-center justify-center" style={{ background: "#F3E8FF" }}>
              <Store className="w-6 h-6" style={{ color: "#7C3AED" }} />
            </div>
            <p className="text-sm font-medium text-gray-700">No active listings</p>
            <p className="text-xs text-gray-400">Mint an agent and list it for sale from the Library.</p>
            <Button size="sm" variant="outline" asChild className="border-purple-200 text-purple-700 hover:bg-purple-50">
              <Link href="/library">Go to Library</Link>
            </Button>
          </div>
        )}

        {/* Listings grid */}
        {!loading && listings.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {listings.map(l => (
              <ListingCard key={l.tokenId.toString()} listing={l} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
