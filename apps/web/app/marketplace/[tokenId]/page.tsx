"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { formatEther, parseAbiItem } from "viem"
import { usePublicClient, useWriteContract, useAccount } from "wagmi"
import { ArrowLeft, ArrowUpRight, BookOpen, CheckCircle, Gavel, Loader2, PartyPopper, Store, Tag } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { WalletButton } from "@/components/WalletButton"
import { BidDialog } from "@/components/BidDialog"
import { type ListingDisplay } from "@/components/ListingCard"
import { BRAIN_ABI, MARKETPLACE_ABI, getContracts } from "@/lib/contracts"
import { APP_CHAIN_ID, CHAIN_NAMES, nativeTokenLabel } from "@/lib/web3"
import { createAgent, updateOnchain } from "@/lib/storage"
import { DEFAULT_POLICY, DEFAULT_MODEL } from "@/lib/types"

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000"

function etherscanTxUrl(chainId: number, hash: string) {
  if (chainId === 11155111) return `https://sepolia.etherscan.io/tx/${hash}`
  if (chainId === 1) return `https://etherscan.io/tx/${hash}`
  return `https://sepolia.etherscan.io/tx/${hash}`
}

function etherscanTokenUrl(chainId: number, contractAddr: string, tokenId: string) {
  const base = chainId === 1 ? "https://etherscan.io" : "https://sepolia.etherscan.io"
  return `${base}/token/${contractAddr}?a=${tokenId}`
}

export default function ListingDetailPage() {
  const params = useParams()
  const contracts = useMemo(() => getContracts(), [])
  const publicClient = usePublicClient({ chainId: contracts?.chainId ?? APP_CHAIN_ID })
  const { address: connectedAddress } = useAccount()
  const { writeContractAsync } = useWriteContract()

  const tokenIdParam = params?.tokenId as string | undefined
  const tokenId = useMemo(() => {
    try { return tokenIdParam ? BigInt(tokenIdParam) : null } catch { return null }
  }, [tokenIdParam])

  const [listing, setListing] = useState<ListingDisplay | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")
  const [bidOpen, setBidOpen] = useState(false)
  const tokenLabel = nativeTokenLabel(contracts?.chainId ?? APP_CHAIN_ID)

  // Accept bid state
  const [accepting, setAccepting] = useState(false)
  const [acceptError, setAcceptError] = useState("")
  const [soldInfo, setSoldInfo] = useState<{ buyer: string; amount: bigint; txHash: string } | null>(null)

  // Bid placed state (for buyer)
  const [bidTxHash, setBidTxHash] = useState<string | null>(null)

  // Past sale detection (for buyers visiting after sale)
  const [pastSale, setPastSale] = useState<{ buyer: string; seller: string; amount: bigint; txHash: string } | null>(null)

  // Library import state (for buyer)
  const [importing, setImporting] = useState(false)
  const [importedId, setImportedId] = useState<string | null>(null)

  const fetchListing = useCallback(async () => {
    if (!contracts || !tokenId || !publicClient) return
    setLoading(true)
    setErrorMsg("")

    try {
      const [listingData, highestBid, meta] = await Promise.all([
        publicClient.readContract({ address: contracts.marketplace, abi: MARKETPLACE_ABI, functionName: "listings", args: [tokenId] }),
        publicClient.readContract({ address: contracts.marketplace, abi: MARKETPLACE_ABI, functionName: "highestBids", args: [tokenId] }),
        publicClient.readContract({ address: contracts.agentBrain, abi: BRAIN_ABI, functionName: "getMeta", args: [tokenId] }),
      ])

      const listingArr = listingData as unknown as [string, bigint, boolean]
      const bidArr = highestBid as unknown as [string, bigint]
      const metaArr = meta as unknown as [string, string, string, string, string, bigint]

      if (!listingArr[2]) {
        // Listing inactive — try to find the SaleFinalized event
        try {
          const currentBlock = await publicClient.getBlockNumber()
          const fromBlock = currentBlock > 40000n ? currentBlock - 40000n : 0n
          const saleLogs = await publicClient.getLogs({
            address: contracts.marketplace,
            event: parseAbiItem("event SaleFinalized(uint256 indexed tokenId, address indexed seller, address indexed buyer, uint256 amount)"),
            args: { tokenId },
            fromBlock, toBlock: "latest",
          })
          if (saleLogs.length > 0) {
            const log = saleLogs[saleLogs.length - 1]
            setPastSale({
              buyer: log.args.buyer as string,
              seller: log.args.seller as string,
              amount: log.args.amount as bigint,
              txHash: log.transactionHash ?? "",
            })
          }
        } catch { /* ignore */ }

        setListing(null)
        setErrorMsg("inactive")
        return
      }

      setListing({
        tokenId,
        seller: listingArr[0],
        minBid: listingArr[1],
        active: listingArr[2],
        highestBidder: bidArr[0],
        highestBidAmount: bidArr[1],
        name: metaArr[1],
        description: metaArr[2],
        tags: metaArr[3],
        creator: metaArr[0],
      })
    } catch (e: unknown) {
      const detail = e instanceof Error ? e.message.split("\n")[0] : "Failed to load listing"
      setErrorMsg(detail === "HTTP request failed." ? "rpc_error" : detail)
    } finally {
      setLoading(false)
    }
  }, [contracts, publicClient, tokenId])

  useEffect(() => { fetchListing() }, [fetchListing])

  const handleAcceptBid = async () => {
    if (!contracts || !publicClient || !tokenId || !listing) return
    setAccepting(true)
    setAcceptError("")
    const buyer = listing.highestBidder
    const amount = listing.highestBidAmount
    try {
      const hash = await writeContractAsync({
        address: contracts.marketplace,
        abi: MARKETPLACE_ABI,
        functionName: "acceptHighestBid",
        args: [tokenId],
      })
      await publicClient.waitForTransactionReceipt({ hash })
      setSoldInfo({ buyer, amount, txHash: hash })
      fetchListing()
    } catch (e: unknown) {
      setAcceptError(e instanceof Error ? e.message.split("\n")[0] : "Transaction failed")
    } finally {
      setAccepting(false)
    }
  }

  // Buyer imports the purchased agent into their library
  const handleImportToLibrary = async () => {
    if (!listing || !contracts || !tokenId) return
    setImporting(true)
    try {
      const record = await createAgent({
        name: listing.name,
        description: listing.description,
        tags: listing.tags ? listing.tags.split(",").map(t => t.trim()).filter(Boolean) : [],
        prompt: "",
        policy: DEFAULT_POLICY,
        model_choice: DEFAULT_MODEL,
      })
      await updateOnchain(record.id, Number(tokenId), contracts.chainId, contracts.agentBrain)
      setImportedId(record.id)
    } catch { /* ignore */ }
    finally { setImporting(false) }
  }

  const tagList = listing?.tags ? listing.tags.split(",").map(t => t.trim()).filter(Boolean) : []
  const hasHighestBid = Boolean(listing && listing.highestBidder !== ZERO_ADDRESS)
  const isSeller = listing && connectedAddress?.toLowerCase() === listing.seller.toLowerCase()
  const isBuyer = listing && connectedAddress?.toLowerCase() !== listing.seller.toLowerCase()
  const isPastBuyer = pastSale && connectedAddress?.toLowerCase() === pastSale.buyer.toLowerCase()

  // ── Sold banner (shown right after seller accepts) ────────────────────────
  if (soldInfo && listing === null) {
    return (
      <PageShell>
        <div className="flex-1 flex items-center justify-center px-6 py-16">
          <div className="max-w-md w-full text-center space-y-6">
            <div className="w-20 h-20 rounded-full mx-auto flex items-center justify-center" style={{ background: "linear-gradient(135deg,#4C1D95,#A855F7)" }}>
              <PartyPopper className="w-9 h-9 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Agent Sold! 🎉</h1>
              <p className="text-sm text-gray-500 mt-1">The ownership has been transferred on-chain.</p>
            </div>
            <div className="rounded-xl border border-purple-100 bg-purple-50 p-5 text-left space-y-3">
              <Row label="Agent" value={`Token #${tokenIdParam}`} />
              <Row label="Sold to" value={`${soldInfo.buyer.slice(0, 6)}…${soldInfo.buyer.slice(-4)}`} mono />
              <Row label="Amount" value={`${formatEther(soldInfo.amount)} ${tokenLabel}`} highlight />
              <Row label="Transaction" value={`${soldInfo.txHash.slice(0, 10)}…${soldInfo.txHash.slice(-6)}`} mono />
            </div>
            <div className="flex flex-col gap-2">
              <a
                href={etherscanTxUrl(contracts?.chainId ?? APP_CHAIN_ID, soldInfo.txHash)}
                target="_blank" rel="noopener noreferrer"
              >
                <Button className="w-full bg-purple-700 hover:bg-purple-800 text-white gap-2">
                  <ArrowUpRight className="w-4 h-4" /> View on Etherscan
                </Button>
              </a>
              <Link href="/marketplace">
                <Button variant="outline" className="w-full border-purple-200 text-purple-700 hover:bg-purple-50">
                  Back to Marketplace
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </PageShell>
    )
  }

  return (
    <PageShell>
      <div className="flex-1 max-w-4xl mx-auto w-full px-6 py-8">

        {/* Loading */}
        {loading && (
          <div className="flex items-center justify-center py-24 gap-2 text-sm text-gray-400">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading listing…
          </div>
        )}

        {/* Inactive listing — sold or cancelled */}
        {!loading && errorMsg === "inactive" && (
          <div className="flex flex-col items-center justify-center py-16 gap-6 text-center">
            {pastSale ? (
              <>
                <div className="w-16 h-16 rounded-full flex items-center justify-center" style={{ background: "#F3E8FF" }}>
                  <CheckCircle className="w-7 h-7 text-purple-600" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">This agent was sold</h2>
                  <p className="text-sm text-gray-500 mt-1">Token #{tokenIdParam} changed hands on-chain.</p>
                </div>
                <div className="rounded-xl border border-purple-100 bg-purple-50 p-5 text-left space-y-3 w-full max-w-sm">
                  <Row label="Sold by" value={`${pastSale.seller.slice(0, 6)}…${pastSale.seller.slice(-4)}`} mono />
                  <Row label="Bought by" value={`${pastSale.buyer.slice(0, 6)}…${pastSale.buyer.slice(-4)}`} mono />
                  <Row label="Sale price" value={`${formatEther(pastSale.amount)} ${tokenLabel}`} highlight />
                </div>
                <div className="flex flex-col gap-2 w-full max-w-sm">
                  {pastSale.txHash && (
                    <a href={etherscanTxUrl(contracts?.chainId ?? APP_CHAIN_ID, pastSale.txHash)} target="_blank" rel="noopener noreferrer">
                      <Button className="w-full bg-purple-700 hover:bg-purple-800 text-white gap-2">
                        <ArrowUpRight className="w-4 h-4" /> View Sale on Etherscan
                      </Button>
                    </a>
                  )}
                  {contracts && pastSale.txHash && (
                    <a href={etherscanTokenUrl(contracts.chainId, contracts.agentBrain, tokenIdParam ?? "")} target="_blank" rel="noopener noreferrer">
                      <Button variant="outline" className="w-full border-purple-200 text-purple-700 hover:bg-purple-50 gap-2">
                        <ArrowUpRight className="w-4 h-4" /> View NFT Ownership on Etherscan
                      </Button>
                    </a>
                  )}
                  {isPastBuyer && !importedId && (
                    <Button
                      onClick={handleImportToLibrary}
                      disabled={importing}
                      className="w-full bg-green-600 hover:bg-green-700 text-white gap-2"
                    >
                      {importing
                        ? <><Loader2 className="w-4 h-4 animate-spin" /> Importing…</>
                        : <><BookOpen className="w-4 h-4" /> Add to My Library</>}
                    </Button>
                  )}
                  {importedId && (
                    <Link href={`/builder?id=${importedId}`}>
                      <Button className="w-full bg-green-600 hover:bg-green-700 text-white gap-2">
                        <CheckCircle className="w-4 h-4" /> Opened in Library ✓
                      </Button>
                    </Link>
                  )}
                </div>
              </>
            ) : (
              <>
                <p className="text-sm text-gray-500">This listing is no longer active.</p>
                <Link href="/marketplace">
                  <Button variant="outline" className="border-purple-200 text-purple-700 hover:bg-purple-50">← Back to Marketplace</Button>
                </Link>
              </>
            )}
          </div>
        )}

        {/* RPC error */}
        {!loading && errorMsg && errorMsg !== "inactive" && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-600">
            {errorMsg === "rpc_error"
              ? `Could not reach the RPC for ${CHAIN_NAMES[contracts?.chainId ?? APP_CHAIN_ID] ?? "the chain"}. Check your network.`
              : errorMsg}
          </div>
        )}

        {/* Active listing */}
        {!loading && !errorMsg && listing && contracts && (
          <div className="space-y-6">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-xs bg-purple-100 text-purple-700">#{listing.tokenId.toString()}</Badge>
                  <h1 className="text-2xl font-semibold text-gray-900">{listing.name}</h1>
                </div>
                {listing.description && <p className="text-sm text-gray-500 mt-2 max-w-2xl">{listing.description}</p>}
              </div>

              <div className="flex gap-2 flex-wrap">
                {/* SELLER: Accept bid */}
                {isSeller && hasHighestBid && (
                  <Button onClick={handleAcceptBid} disabled={accepting} className="bg-green-600 hover:bg-green-700 text-white gap-2">
                    {accepting
                      ? <><Loader2 className="w-4 h-4 animate-spin" /> Accepting…</>
                      : <><CheckCircle className="w-4 h-4" /> Accept {formatEther(listing.highestBidAmount)} {tokenLabel}</>}
                  </Button>
                )}
                {/* BUYER: Place bid */}
                {isBuyer && (
                  <Button onClick={() => setBidOpen(true)} className="bg-gray-900 hover:bg-gray-700 text-white gap-2">
                    <Gavel className="w-4 h-4" /> Place Bid
                  </Button>
                )}
              </div>
            </div>

            {acceptError && <p className="text-xs text-red-500">{acceptError}</p>}

            {/* Bid placed success banner */}
            {bidTxHash && (
              <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-sm text-green-700">
                  <CheckCircle className="w-4 h-4 shrink-0" />
                  <span>Bid placed successfully! The seller will be notified.</span>
                </div>
                <a href={etherscanTxUrl(contracts.chainId, bidTxHash)} target="_blank" rel="noopener noreferrer"
                  className="text-xs text-green-700 underline underline-offset-2 shrink-0 flex items-center gap-1">
                  View on Etherscan <ArrowUpRight className="w-3 h-3" />
                </a>
              </div>
            )}

            {tagList.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {tagList.map(tag => (
                  <span key={tag} className="inline-flex items-center gap-1 text-xs text-gray-500 bg-gray-100 rounded px-2 py-1">
                    <Tag className="w-3 h-3" /> {tag}
                  </span>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-lg border border-gray-200 p-4 space-y-3">
                <h2 className="text-sm font-semibold text-gray-900">Listing</h2>
                <DetailRow label="Minimum bid" value={`${formatEther(listing.minBid)} ${tokenLabel}`} />
                <DetailRow label="Seller" value={`${listing.seller.slice(0, 6)}…${listing.seller.slice(-4)}`} mono />
                <DetailRow label="Creator" value={`${listing.creator.slice(0, 6)}…${listing.creator.slice(-4)}`} mono />
                <DetailRow label="Chain" value={CHAIN_NAMES[contracts.chainId] ?? `Chain ${contracts.chainId}`} />
                <a href={etherscanTokenUrl(contracts.chainId, contracts.agentBrain, listing.tokenId.toString())}
                  target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-purple-600 hover:text-purple-800 underline underline-offset-2 mt-1">
                  View NFT on Etherscan <ArrowUpRight className="w-3 h-3" />
                </a>
              </div>

              <div className="rounded-lg border border-gray-200 p-4 space-y-3">
                <h2 className="text-sm font-semibold text-gray-900">Bidding</h2>
                <DetailRow
                  label="Highest bid"
                  value={hasHighestBid ? `${formatEther(listing.highestBidAmount)} ${tokenLabel}` : "No bids yet"}
                />
                <DetailRow
                  label="Highest bidder"
                  value={hasHighestBid ? `${listing.highestBidder.slice(0, 6)}…${listing.highestBidder.slice(-4)}` : "—"}
                  mono={hasHighestBid}
                />
                {connectedAddress?.toLowerCase() === listing.highestBidder.toLowerCase() && hasHighestBid && (
                  <div className="rounded-md border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-700 flex items-center gap-1.5">
                    <CheckCircle className="w-3.5 h-3.5" /> You are the highest bidder
                  </div>
                )}
                <div className="rounded-md border border-gray-100 bg-gray-50 px-3 py-2 text-xs text-gray-500">
                  <Store className="w-3.5 h-3.5 inline mr-1.5" />
                  Bids must exceed the current highest amount or the minimum bid.
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {listing && contracts && (
        <BidDialog
          open={bidOpen}
          onClose={() => setBidOpen(false)}
          onSuccess={(txHash?: string) => {
            setBidOpen(false)
            if (txHash) setBidTxHash(txHash)
            fetchListing()
          }}
          tokenId={listing.tokenId}
          marketplaceAddress={contracts.marketplace}
          chainId={contracts.chainId}
          minBid={listing.minBid}
          currentHighestBid={listing.highestBidAmount}
        />
      )}
    </PageShell>
  )
}

// ─── Layout shell ─────────────────────────────────────────────────────────────
function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      <header className="h-14 border-b border-gray-200 flex items-center justify-between px-6 shrink-0">
        <div className="flex items-center gap-3">
          <Link href="/marketplace" className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-900 transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" /> Marketplace
          </Link>
          <span className="text-gray-300">/</span>
          <span className="text-sm font-semibold text-gray-900">Listing</span>
        </div>
        <WalletButton />
      </header>
      {children}
    </div>
  )
}

// ─── Small helpers ────────────────────────────────────────────────────────────
function DetailRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="space-y-0.5">
      <span className="text-xs text-gray-400">{label}</span>
      <p className={`text-sm text-gray-800 ${mono ? "font-mono" : ""}`}>{value}</p>
    </div>
  )
}

function Row({ label, value, mono, highlight }: { label: string; value: string; mono?: boolean; highlight?: boolean }) {
  return (
    <div className="flex justify-between items-center text-sm">
      <span className="text-gray-500">{label}</span>
      <span className={`${mono ? "font-mono" : ""} ${highlight ? "font-semibold text-purple-700" : "text-gray-800"}`}>{value}</span>
    </div>
  )
}
