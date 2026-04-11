"use client"

import Link from "next/link"
import { formatEther } from "viem"
import { Tag, Gavel, ArrowRight } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { nativeTokenLabel } from "@/lib/web3"
import { getContracts } from "@/lib/contracts"

export interface ListingDisplay {
  tokenId: bigint
  seller: string
  minBid: bigint
  active: boolean
  highestBidder: string
  highestBidAmount: bigint
  // metadata
  name: string
  description: string
  tags: string
  creator: string
}

interface ListingCardProps {
  listing: ListingDisplay
}

export function ListingCard({ listing }: ListingCardProps) {
  const hasHighestBid = listing.highestBidder !== "0x0000000000000000000000000000000000000000"
  const contracts = getContracts()
  const tokenLabel = nativeTokenLabel(contracts?.chainId ?? 11155111)
  const tagList = listing.tags ? listing.tags.split(",").map(t => t.trim()).filter(Boolean) : []

  return (
    <div className="rounded-lg bg-white p-4 hover:shadow-md transition-all duration-150" style={{ border: "1px solid #E9D5FF" }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#DDD6FE'; e.currentTarget.style.boxShadow = '0 4px 24px rgba(139,92,246,0.08)' }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#E9D5FF'; e.currentTarget.style.boxShadow = 'none' }}
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-xs shrink-0 bg-purple-100 text-purple-700">#{listing.tokenId.toString()}</Badge>
            <h3 className="text-sm font-semibold text-gray-900 truncate">{listing.name}</h3>
          </div>
          {listing.description && (
            <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{listing.description}</p>
          )}
        </div>
      </div>

      {tagList.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-3">
          {tagList.slice(0, 3).map(tag => (
            <span key={tag} className="inline-flex items-center gap-1 text-xs rounded px-1.5 py-0.5" style={{ background: "#F3E8FF", color: "#7C3AED" }}>
              <Tag className="w-2.5 h-2.5" />{tag}
            </span>
          ))}
        </div>
      )}

      <div className="space-y-1 pt-2 mt-2" style={{ borderTop: "1px solid #EDE9FE" }}>
        <div className="flex justify-between text-xs">
          <span className="text-gray-400">Min bid</span>
          <span className="font-mono text-gray-700">{formatEther(listing.minBid)} {tokenLabel}</span>
        </div>
        {hasHighestBid && (
          <div className="flex justify-between text-xs">
            <span className="text-gray-400 flex items-center gap-1">
              <Gavel className="w-3 h-3" /> Highest bid
            </span>
            <span className="font-mono text-gray-900 font-medium">{formatEther(listing.highestBidAmount)} {tokenLabel}</span>
          </div>
        )}
        <div className="flex justify-between text-xs">
          <span className="text-gray-400">Seller</span>
          <span className="font-mono text-gray-500">{listing.seller.slice(0, 6)}…{listing.seller.slice(-4)}</span>
        </div>
      </div>

      <Button size="sm" variant="outline" className="w-full mt-3 h-7 text-xs border-purple-200 text-purple-700 hover:bg-purple-50" asChild>
        <Link href={`/marketplace/${listing.tokenId.toString()}`}>
          View Listing <ArrowRight className="w-3 h-3 ml-1" />
        </Link>
      </Button>
    </div>
  )
}
