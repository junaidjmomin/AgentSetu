/**
 * Static ABIs and deployed address loader.
 * Addresses come from contracts.local.json and contracts.zerog.json, written by
 * contracts/relative/scripts/export-contracts.ts.
 */

import { parseAbi } from "viem"
import localAddrs from "./contracts.local.json"
import zerogAddrs from "./contracts.zerog.json"

export const BRAIN_ABI = parseAbi([
  "function mint(string name_, string description_, string tags_, string prompt_) returns (uint256)",
  "function getMeta(uint256 tokenId) view returns (address creator, string name_, string description_, string tags_, string prompt_, uint64 createdAt)",
  "function updateMeta(uint256 tokenId, string name_, string description_, string tags_, string prompt_)",
  "function totalMinted() view returns (uint256)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function approve(address to, uint256 tokenId)",
  "function getApproved(uint256 tokenId) view returns (address)",
  "function balanceOf(address owner) view returns (uint256)",
  "event Minted(uint256 indexed tokenId, address indexed owner, address indexed creator, string name)",
  "event Transfer(address indexed from, address indexed to, uint256 indexed tokenId)",
  "event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId)",
])

export const MARKETPLACE_ABI = parseAbi([
  "function createListing(uint256 tokenId, uint256 minBid)",
  "function placeBid(uint256 tokenId) payable",
  "function acceptHighestBid(uint256 tokenId)",
  "function cancelListing(uint256 tokenId)",
  "function listings(uint256 tokenId) view returns (address seller, uint256 minBid, bool active)",
  "function highestBids(uint256 tokenId) view returns (address bidder, uint256 amount)",
  "function nft() view returns (address)",
  "event Listed(uint256 indexed tokenId, address indexed seller, uint256 minBid)",
  "event BidPlaced(uint256 indexed tokenId, address indexed bidder, uint256 amount)",
  "event BidRefunded(uint256 indexed tokenId, address indexed bidder, uint256 amount)",
  "event SaleFinalized(uint256 indexed tokenId, address indexed seller, address indexed buyer, uint256 amount)",
  "event ListingCancelled(uint256 indexed tokenId, address indexed seller)",
])

export interface ContractAddresses {
  chainId: number
  agentBrain: `0x${string}`
  marketplace: `0x${string}`
}

type DeploymentAddresses = {
  chainId?: number
  agentBrain?: string
  marketplace?: string
}

const ZERO = "0x0000000000000000000000000000000000000000"
const deployments = [localAddrs, zerogAddrs] as const satisfies readonly DeploymentAddresses[]

function isDeployed(addr: string | undefined) {
  return Boolean(addr && addr !== ZERO && addr !== "0x0...")
}

function configuredChainId(): number {
  return Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? localAddrs.chainId ?? 31337)
}

/** Returns contract addresses for the configured chain, or null if not yet deployed. */
export function getContracts(): ContractAddresses | null {
  const chainId = configuredChainId()
  const addrs = deployments.find((entry) => Number(entry.chainId) === chainId)
  if (!addrs) return null

  const { agentBrain, marketplace } = addrs
  if (!isDeployed(agentBrain) || !isDeployed(marketplace)) return null

  return {
    chainId: Number(addrs.chainId),
    agentBrain: agentBrain as `0x${string}`,
    marketplace: marketplace as `0x${string}`,
  }
}
