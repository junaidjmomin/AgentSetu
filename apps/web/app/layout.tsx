import type { Metadata } from "next"
import "./globals.css"
import { Providers } from "./providers"

export const metadata: Metadata = {
  title: "ØG.AI — The Blockchain for AI Agents",
  description: "Zero Gravity: The decentralized AI operating system. Build, deploy, and scale AI agents on-chain with infinite throughput and modular infrastructure.",
  keywords: ["AI agents", "blockchain", "decentralized AI", "zero gravity", "0G", "web3", "infrastructure"],
  openGraph: {
    title: "ØG.AI — The Blockchain for AI Agents",
    description: "Zero Gravity: The decentralized AI operating system powering the next generation of AI agents.",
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
