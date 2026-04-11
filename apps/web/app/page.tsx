import Link from "next/link"
import { ArrowRight, Cpu, Lock, Zap } from "lucide-react"

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-text-primary flex flex-col font-body selection:bg-primary/20">
      {/* Gradients */}
      <div className="fixed inset-0 pointer-events-none -z-10" style={{ background: 'linear-gradient(135deg, #05070A 0%, #0A0E14 45%, #10192A 100%)' }} />
      <div className="fixed top-[-20%] left-[-10%] w-[60%] h-[60%] rounded-full blur-[120px] pointer-events-none -z-10" style={{ background: 'radial-gradient(circle, rgba(111,231,255,0.06) 0%, transparent 70%)' }} />
      <div className="fixed bottom-[-20%] right-[-10%] w-[60%] h-[60%] rounded-full blur-[120px] pointer-events-none -z-10" style={{ background: 'radial-gradient(circle, rgba(124,140,255,0.06) 0%, transparent 70%)' }} />
      
      {/* Nav */}
      <nav className="sticky top-0 z-50 border-b border-white/5 bg-[#05070A]/70 backdrop-blur-md px-6 py-4 flex items-center justify-between">
        <span className="font-bold text-heading tracking-tight text-lg" style={{ fontFamily: 'var(--font-heading)' }}>AgentSetu</span>
        <div className="flex items-center gap-6">
          <Link href="/library" className="text-sm font-medium text-text-muted hover:text-text-primary transition-colors">
            Library
          </Link>
          <Link href="/docs" className="text-sm font-medium text-text-muted hover:text-text-primary transition-colors">
            Docs
          </Link>
          <Link href="/examples" className="text-sm font-medium text-text-muted hover:text-text-primary transition-colors">
            Examples
          </Link>
          <Link
            href="/builder"
            className="text-sm font-medium bg-white/5 border border-white/10 text-text-primary px-5 py-2 rounded-full hover:bg-white/10 hover:border-white/20 transition-all backdrop-blur-md"
          >
            Open Builder
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <main className="flex-1 flex flex-col items-start justify-center px-8 md:px-24 py-24 text-left max-w-[1280px] w-full mx-auto">
        <div className="max-w-3xl space-y-8">
          <div className="inline-flex items-center gap-2.5 border border-primary/20 rounded-full px-4 py-1.5 text-xs font-semibold text-[#BDF5FF] bg-primary/10 shadow-[0_0_20px_rgba(111,231,255,0.15)]">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
            </span>
            Powered by 0G Compute · Google ADK
          </div>

          <h1 className="text-6xl md:text-7xl font-bold tracking-tight text-heading leading-[1.05]" style={{ fontFamily: 'var(--font-heading)', letterSpacing: '-0.03em' }}>
            <span className="block mb-2">AI agents as</span>
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-accent">structured specs</span>
          </h1>

          <p className="text-xl text-text-secondary leading-relaxed max-w-2xl font-medium" style={{ letterSpacing: '-0.01em' }}>
            Define an agent with a prompt, policy, and model. Run it instantly. Package it as an NFT and transfer ownership natively with the encrypted brain.
          </p>

          <div className="flex items-center gap-4 pt-6">
            <Link
              href="/builder"
              className="inline-flex items-center gap-2 bg-primary text-[#041018] px-7 py-3.5 rounded-full text-base font-bold transition-all shadow-[0_0_24px_rgba(111,231,255,0.24)] hover:bg-primary-hover hover:scale-[1.02] active:scale-95"
            >
              Open Builder
              <ArrowRight className="w-5 h-5" />
            </Link>
            <Link
              href="/library"
              className="inline-flex items-center gap-2 bg-white/5 border border-white/10 text-text-primary px-7 py-3.5 rounded-full text-base font-semibold hover:bg-white/10 transition-all backdrop-blur-md hover:border-white/25"
            >
              Agent Library
            </Link>
          </div>
        </div>
      </main>

      {/* Feature strip */}
      <section className="border-t border-white/5 px-8 md:px-24 py-20 bg-black/20 backdrop-blur-sm relative z-10 w-full">
        <div className="max-w-[1280px] mx-auto grid grid-cols-1 sm:grid-cols-3 gap-12">
          
          <div className="group flex flex-col gap-4 p-8 rounded-3xl bg-[#0E131B]/80 border border-white/5 hover:border-primary/30 transition-colors shadow-card backdrop-blur-md relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-b from-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex  items-center justify-center mb-2 shadow-[0_0_15px_rgba(111,231,255,0.15)] ring-1 ring-primary/30">
              <Cpu className="w-6 h-6 text-primary" />
            </div>
            <h3 className="text-xl font-bold text-heading" style={{ fontFamily: 'var(--font-heading)' }}>Spec-driven agents</h3>
            <p className="text-base text-text-muted leading-relaxed font-medium">
              Define behaviour with a structured JSON spec — prompt, policy, model. Absolute technical clarity, no redundant code required.
            </p>
          </div>

          <div className="group flex flex-col gap-4 p-8 rounded-3xl bg-[#0E131B]/80 border border-white/5 hover:border-accent/40 transition-colors shadow-card backdrop-blur-md relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-b from-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="w-12 h-12 rounded-xl bg-accent/10 border border-accent/20 flex  items-center justify-center mb-2 shadow-[0_0_15px_rgba(168,181,255,0.15)] ring-1 ring-accent/30">
              <Zap className="w-6 h-6 text-accent" />
            </div>
            <h3 className="text-xl font-bold text-heading" style={{ fontFamily: 'var(--font-heading)' }}>Instant execution</h3>
            <p className="text-base text-text-muted leading-relaxed font-medium">
              Agents run on-demand via the infrastructure core. See the full cryptographic trace per response instantly.
            </p>
          </div>

          <div className="group flex flex-col gap-4 p-8 rounded-3xl bg-[#0E131B]/80 border border-white/5 hover:border-success/30 transition-colors shadow-card backdrop-blur-md relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-b from-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
            <div className="w-12 h-12 rounded-xl bg-success/10 border border-success/20 flex  items-center justify-center mb-2 shadow-[0_0_15px_rgba(111,255,176,0.15)] ring-1 ring-success/30">
              <Lock className="w-6 h-6 text-success" />
            </div>
            <h3 className="text-xl font-bold text-heading" style={{ fontFamily: 'var(--font-heading)' }}>NFT-gated access</h3>
            <p className="text-base text-text-muted leading-relaxed font-medium">
              The agent brain is encrypted and rigidly bound to an NFT access token. Ownership transfer rotates the cryptographic key organically.
            </p>
          </div>

        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/5 bg-[#05070A] px-6 py-8 text-center relative z-20">
        <p className="text-sm font-medium text-text-muted">AgentSetu · Built with Google ADK + 0G Compute</p>
      </footer>
    </div>
  )
}

