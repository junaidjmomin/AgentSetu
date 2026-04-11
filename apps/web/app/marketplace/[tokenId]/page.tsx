"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { formatEther } from "viem"
import { usePublicClient, useWriteContract, useAccount } from "wagmi"
import { ArrowLeft, CheckCircle, Gavel, Loader2, Store, Tag } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { WalletButton } from "@/components/WalletButton"
import { BidDialog } from "@/components/BidDialog"
import { type ListingDisplay } from "@/components/ListingCard"
import { BRAIN_ABI, MARKETPLACE_ABI, getContracts } from "@/lib/contracts"
import { APP_CHAIN_ID, CHAIN_NAMES, nativeTokenLabel } from "@/lib/web3"

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000"

export default function ListingDetailPage() {
  const params = useParams()
  const contracts = useMemo(() => getContracts(), [])
  const publicClient = usePublicClient({ chainId: contracts?.chainId ?? APP_CHAIN_ID })

  const tokenIdParam = params?.tokenId as string | undefined
  const tokenId = useMemo(() => {
    try {
      return tokenIdParam ? BigInt(tokenIdParam) : null
    } catch {
      return null
    }
  }, [tokenIdParam])

  const { address: connectedAddress } = useAccount()
  const { writeContractAsync } = useWriteContract()

  const [listing, setListing] = useState<ListingDisplay | null>(null)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")
  const [bidOpen, setBidOpen] = useState(false)
  const [accepting, setAccepting] = useState(false)
  const [acceptError, setAcceptError] = useState("")
  const [acceptDone, setAcceptDone] = useState(false)

  const tokenLabel = nativeTokenLabel(contracts?.chainId ?? APP_CHAIN_ID)

  const handleAcceptBid = async () => {
    if (!contracts || !publicClient || !tokenId) return
    setAccepting(true)
    setAcceptError("")
    try {
      const hash = await writeContractAsync({
        address: contracts.marketplace,
        abi: MARKETPLACE_ABI,
        functionName: "acceptHighestBid",
        args: [tokenId],
      })
      await publicClient.waitForTransactionReceipt({ hash })
      setAcceptDone(true)
      fetchListing()
    } catch (e: unknown) {
      setAcceptError(e instanceof Error ? e.message.split("\n")[0] : "Transaction failed")
    } finally {
      setAccepting(false)
    }
  }

  const fetchListing = useCallback(async () => {
    if (!contracts) return
    if (!tokenId) {
      setErrorMsg("Invalid token id.")
      return
    }
    if (!publicClient) {
      setErrorMsg(`Could not create a public client for ${CHAIN_NAMES[contracts.chainId] ?? `chain ${contracts.chainId}`}.`)
      return
    }

    setLoading(true)
    setErrorMsg("")

    try {
      const [listingData, highestBid, meta] = await Promise.all([
        publicClient.readContract({
          address: contracts.marketplace,
          abi: MARKETPLACE_ABI,
          functionName: "listings",
          args: [tokenId],
        }),
        publicClient.readContract({
          address: contracts.marketplace,
          abi: MARKETPLACE_ABI,
          functionName: "highestBids",
          args: [tokenId],
        }),
        publicClient.readContract({
          address: contracts.agentBrain,
          abi: BRAIN_ABI,
          functionName: "getMeta",
          args: [tokenId],
        }),
      ])

      const listingArr = listingData as unknown as [string, bigint, boolean]
      const bidArr = highestBid as unknown as [string, bigint]
      const metaArr = meta as unknown as [string, string, string, string, string, bigint]

      if (!listingArr[2]) {
        setListing(null)
        setErrorMsg("Listing not found or no longer active.")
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
      if (detail === "HTTP request failed.") {
        const chainLabel = CHAIN_NAMES[contracts.chainId] ?? `chain ${contracts.chainId}`
        setErrorMsg(`Could not reach the RPC for ${chainLabel}. Check NEXT_PUBLIC_RPC_URL and your active network.`)
      } else {
        setErrorMsg(detail)
      }
    } finally {
      setLoading(false)
    }
  }, [contracts, publicClient, tokenId])

  useEffect(() => { fetchListing() }, [fetchListing])

  const tagList = listing?.tags ? listing.tags.split(",").map((tag) => tag.trim()).filter(Boolean) : []
  const hasHighestBid = Boolean(listing && listing.highestBidder !== ZERO_ADDRESS)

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

      <div className="flex-1 max-w-4xl mx-auto w-full px-6 py-8">
        {!contracts && (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-700">
            Contracts not deployed for the configured chain.
          </div>
        )}

        {loading && (
          <div className="flex items-center justify-center py-24 gap-2 text-sm text-gray-400">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading listing…
          </div>
        )}

        {!loading && errorMsg && (
          <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-600">
            {errorMsg}
          </div>
        )}

        {!loading && !errorMsg && listing && contracts && (
          <div className="space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-xs">#{listing.tokenId.toString()}</Badge>
                  <h1 className="text-2xl font-semibold text-gray-900">{listing.name}</h1>
                </div>
                {listing.description && (
                  <p className="text-sm text-gray-500 mt-2 max-w-2xl">{listing.description}</p>
                )}
              </div>
              <div className="flex gap-2">
                {/* Seller: Accept highest bid */}
                {listing && connectedAddress?.toLowerCase() === listing.seller.toLowerCase() && hasHighestBid && !acceptDone && (
                  <Button
                    onClick={handleAcceptBid}
                    disabled={accepting}
                    className="bg-green-600 hover:bg-green-700 text-white"
                  >
                    {accepting
                      ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Accepting…</>
                      : <><CheckCircle className="w-4 h-4 mr-2" /> Accept Bid ({formatEther(listing.highestBidAmount)} {tokenLabel})</>}
                  </Button>
                )}
                {acceptDone && (
                  <span className="text-sm text-green-600 font-medium flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4" /> Sold!
                  </span>
                )}
                {/* Buyer: Place bid (only if not the seller) */}
                {listing && connectedAddress?.toLowerCase() !== listing.seller.toLowerCase() && (
                  <Button onClick={() => setBidOpen(true)} className="bg-gray-900 hover:bg-gray-700 text-white">
                    <Gavel className="w-4 h-4 mr-2" /> Place Bid
                  </Button>
                )}
              </div>
            </div>

            {tagList.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {tagList.map((tag) => (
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
                <DetailRow label="Seller" value={`${listing.seller.slice(0, 6)}...${listing.seller.slice(-4)}`} mono />
                <DetailRow label="Creator" value={`${listing.creator.slice(0, 6)}...${listing.creator.slice(-4)}`} mono />
                <DetailRow label="Chain" value={CHAIN_NAMES[contracts.chainId] ?? `Chain ${contracts.chainId}`} />
              </div>

              <div className="rounded-lg border border-gray-200 p-4 space-y-3">
                <h2 className="text-sm font-semibold text-gray-900">Bidding</h2>
                <DetailRow
                  label="Highest bid"
                  value={hasHighestBid ? `${formatEther(listing.highestBidAmount)} ${tokenLabel}` : "No bids yet"}
                />
                <DetailRow
                  label="Highest bidder"
                  value={hasHighestBid ? `${listing.highestBidder.slice(0, 6)}...${listing.highestBidder.slice(-4)}` : "—"}
                  mono={hasHighestBid}
                />
                <div className="rounded-md border border-gray-100 bg-gray-50 px-3 py-2 text-xs text-gray-500">
                  <Store className="w-3.5 h-3.5 inline mr-1.5" />
                  Bids must be above the current highest amount or the minimum bid.
                </div>
                {acceptError && (
                  <p className="text-xs text-red-500">{acceptError}</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {listing && contracts && (
        <BidDialog
          open={bidOpen}
          onClose={() => setBidOpen(false)}
          onSuccess={() => {
            setBidOpen(false)
            fetchListing()
          }}
          tokenId={listing.tokenId}
          marketplaceAddress={contracts.marketplace}
          chainId={contracts.chainId}
          minBid={listing.minBid}
          currentHighestBid={listing.highestBidAmount}
        />
      )}
    </div>
  )
}

function DetailRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="space-y-0.5">
      <span className="text-xs text-gray-400">{label}</span>
      <p className={`text-sm text-gray-800 ${mono ? "font-mono" : ""}`}>{value}</p>
    </div>
  )
}
