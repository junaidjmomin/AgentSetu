import type { Metadata } from "next"
import "./globals.css"
import { Providers } from "./providers"

export const metadata: Metadata = {
  title: "AgentSetu — Build, Run and Own AI Agents",
  description: "A full-stack agent builder, execution workspace and testnet NFT marketplace.",
  keywords: ["AI agents", "blockchain", "decentralized AI", "zero gravity", "0G", "web3", "infrastructure"],
  openGraph: {
    title: "AgentSetu — Build, Run and Own AI Agents",
    description: "Build reusable agents, inspect execution traces and explore on-chain agent ownership.",
    type: "website",
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
