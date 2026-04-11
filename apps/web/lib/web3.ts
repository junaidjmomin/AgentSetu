import { createConfig } from "wagmi"
import { hardhat, sepolia } from "wagmi/chains"
import { defineChain, fallback, http, type Chain } from "viem"
import { injected } from "wagmi/connectors"
import localAddrs from "./contracts.local.json"

/** 0G Galileo Testnet — not in viem's built-in chains yet */
export const zerogTestnet = defineChain({
  id: 16602,
  name: "0G Galileo Testnet",
  nativeCurrency: { name: "0G", symbol: "0G", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://evmrpc-testnet.0g.ai"] },
  },
  blockExplorers: {
    default: { name: "0G Scan", url: "https://chainscan-galileo.0g.ai" },
  },
  testnet: true,
})

export const CHAIN_NAMES: Record<number, string> = {
  [hardhat.id]: "Localhost 31337",
  [sepolia.id]: "Sepolia",
  [zerogTestnet.id]: "0G Galileo Testnet",
}

const DEFAULT_LOCAL_CHAIN_ID = Number(localAddrs.chainId ?? hardhat.id)
const SEPOLIA_DEFAULT_RPC_URL = "https://ethereum-sepolia-rpc.publicnode.com"
const SEPOLIA_FALLBACK_URLS = [
  "https://ethereum-sepolia-rpc.publicnode.com",
  "https://rpc.sepolia.org",
  "https://sepolia.gateway.tenderly.co",
  "https://rpc2.sepolia.org",
]

export function defaultRpcUrlForChain(chainId: number): string {
  if (chainId === hardhat.id) return "http://127.0.0.1:8545"
  if (chainId === sepolia.id) return SEPOLIA_DEFAULT_RPC_URL
  if (chainId === zerogTestnet.id) return "https://evmrpc-testnet.0g.ai"
  return "http://127.0.0.1:8545"
}

export const APP_CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? DEFAULT_LOCAL_CHAIN_ID)
export const APP_RPC_URL = process.env.NEXT_PUBLIC_RPC_URL ?? defaultRpcUrlForChain(APP_CHAIN_ID)

export function getChainById(chainId: number): Chain {
  if (chainId === sepolia.id) return sepolia
  if (chainId === zerogTestnet.id) return zerogTestnet
  return hardhat
}

export function nativeTokenLabel(chainId: number): string {
  if (chainId === sepolia.id) return "SepoliaETH"
  if (chainId === zerogTestnet.id) return "0G"
  return "ETH"
}

function rpcUrlsForChain(chainId: number): string[] {
  const primary = APP_CHAIN_ID === chainId ? APP_RPC_URL : defaultRpcUrlForChain(chainId)

  if (chainId === sepolia.id) {
    // Deduplicated list: Alchemy (from .env.local) first, then public fallbacks
    return Array.from(new Set([primary, ...SEPOLIA_FALLBACK_URLS]))
  }

  return [primary]
}

function transportForChain(chainId: number) {
  const urls = rpcUrlsForChain(chainId)
  if (urls.length === 1) return http(urls[0])
  return fallback(urls.map((url) => http(url)))
}

/** Wagmi v2 config — supports localhost, Sepolia, and 0G Galileo. */
export const wagmiConfig = createConfig({
  chains: [hardhat, sepolia, zerogTestnet],
  connectors: [injected()],
  transports: {
    [hardhat.id]: transportForChain(hardhat.id),
    [sepolia.id]: transportForChain(sepolia.id),
    [zerogTestnet.id]: transportForChain(zerogTestnet.id),
  },
  ssr: true,
})

export const SUPPORTED_CHAIN_IDS = [hardhat.id, sepolia.id, zerogTestnet.id] as const
export type SupportedChainId = (typeof SUPPORTED_CHAIN_IDS)[number]
