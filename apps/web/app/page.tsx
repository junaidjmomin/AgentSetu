"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { ArrowRight, ArrowUpRight, BookOpen, Github, ChevronRight } from "lucide-react"
import Navbar from "@/components/Navbar"

/* ─── Count-Up Animation Component ─── */
function CountUpNumber({ target, inView }: { target: string; inView: boolean }) {
  const [display, setDisplay] = useState("0")

  useEffect(() => {
    if (!inView) return
    if (target === "∞") { setDisplay("∞"); return }

    const match = target.match(/^(\d+(?:\.\d+)?)(.*)$/)
    if (!match) { setDisplay(target); return }

    const num = parseFloat(match[1])
    const suffix = match[2]
    const duration = 1600
    let startTime: number | null = null

    const animate = (t: number) => {
      if (!startTime) startTime = t
      const progress = Math.min((t - startTime) / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplay(Math.floor(eased * num) + suffix)
      if (progress < 1) requestAnimationFrame(animate)
    }

    requestAnimationFrame(animate)
  }, [inView, target])

  return <>{display}</>
}

/* ─── Hero Network Graph Data ─── */
const networkNodes = [
  { cx: 920, cy: 85, r: 3.5, dur: 4.2, delay: 0 },
  { cx: 1060, cy: 145, r: 2.5, dur: 5.5, delay: 0.8 },
  { cx: 1210, cy: 65, r: 3, dur: 6.1, delay: 1.6 },
  { cx: 1310, cy: 185, r: 2.5, dur: 4.8, delay: 0.3 },
  { cx: 960, cy: 210, r: 2, dur: 7.2, delay: 2.1 },
  { cx: 1155, cy: 255, r: 3, dur: 5.3, delay: 1.1 },
  { cx: 810, cy: 160, r: 2, dur: 6.4, delay: 0.6 },
  { cx: 1390, cy: 110, r: 2.5, dur: 4.1, delay: 2.6 },
  { cx: 110, cy: 55, r: 1.8, dur: 8.0, delay: 1.0 },
  { cx: 270, cy: 35, r: 2, dur: 5.2, delay: 3.0 },
  { cx: 430, cy: 75, r: 1.8, dur: 7.0, delay: 0.5 },
  { cx: 1100, cy: 320, r: 2, dur: 6.8, delay: 1.8 },
]
const networkLines = [
  [920, 85, 1060, 145], [1060, 145, 1210, 65], [1060, 145, 1310, 185],
  [1210, 65, 1390, 110], [1310, 185, 1155, 255], [960, 210, 1155, 255],
  [810, 160, 960, 210], [810, 160, 920, 85], [110, 55, 270, 35],
  [270, 35, 430, 75], [1060, 145, 960, 210],
]

/* ─── Intersection Observer Hook ─── */
function useInView(threshold = 0.15) {
  const ref = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setInView(true); obs.disconnect() } },
      { threshold }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [threshold])
  return { ref, inView }
}

/* ─── Stats Data ─── */
const stats = [
  { number: "28M+", label: "Transactions", sublabel: "PROCESSED ON-CHAIN" },
  { number: "346K+", label: "AI Agents", sublabel: "DEPLOYED & ACTIVE" },
  { number: "50TB+", label: "Data Stored", sublabel: "DECENTRALIZED STORAGE" },
  { number: "∞", label: "Throughput", sublabel: "INFINITE SCALABILITY", isIcon: true },
]

/* ─── Features Data ─── */
const features = [
  {
    title: "Decentralized AI Compute",
    description: "Run AI models on a global network of decentralized nodes. No single point of failure, no vendor lock-in.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <line x1="9" y1="4" x2="9" y2="20" />
        <line x1="15" y1="4" x2="15" y2="20" />
        <line x1="4" y1="9" x2="20" y2="9" />
        <line x1="4" y1="15" x2="20" y2="15" />
      </svg>
    ),
  },
  {
    title: "On-chain Agent Registry",
    description: "Every AI agent is a verifiable, composable on-chain entity with full transparency and provenance.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2L2 7l10 5 10-5-10-5z" />
        <path d="M2 17l10 5 10-5" />
        <path d="M2 12l10 5 10-5" />
      </svg>
    ),
  },
  {
    title: "Modular Data Layer",
    description: "50TB+ of decentralized storage with erasure coding and data availability sampling built in.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="12" cy="5" rx="9" ry="3" />
        <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
        <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
      </svg>
    ),
  },
  {
    title: "Cryptographic Verification",
    description: "Every inference, every transaction, every trace — cryptographically signed and publicly verifiable.",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <polyline points="9 12 11 14 15 10" />
      </svg>
    ),
  },
]

/* ─── Ecosystem Partners ─── */
const partners = [
  "Google ADK", "0G Labs", "Ethereum", "Polygon", "Chainlink",
  "Filecoin", "Arweave", "The Graph",
]

export default function LandingPage() {
  const statSection = useInView(0.2)
  const featureSection = useInView(0.1)
  const ecosystemSection = useInView(0.2)
  const ctaSection = useInView(0.2)

  return (
    <div style={{ minHeight: "100vh", background: "#FFFFFF" }}>
      <Navbar />

      {/* ═══════════════════════════════════════════════
          HERO SECTION — Full-bleed surreal landscape
      ═══════════════════════════════════════════════ */}
      <section
        id="hero-section"
        style={{
          position: "relative",
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        {/* Hero Background — Gradient-based surreal landscape */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            zIndex: 0,
          }}
        >
          {/* Sky gradient */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: "linear-gradient(180deg, #7DD3FC 0%, #BAE6FD 20%, #E0F2FE 35%, #FFFFFF 50%, #EDE9FE 60%, #DDD6FE 70%, #C084FC 80%, #8B5CF6 88%, #4C1D95 96%, #312E81 100%)",
            }}
          />
          {/* Surreal hills — layered wave shapes */}
          <svg
            viewBox="0 0 1440 600"
            preserveAspectRatio="none"
            style={{
              position: "absolute",
              bottom: 0,
              left: 0,
              width: "100%",
              height: "55%",
              zIndex: 1,
            }}
          >
            <defs>
              <linearGradient id="hill1" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#E879F9" />
                <stop offset="50%" stopColor="#A855F7" />
                <stop offset="100%" stopColor="#7C3AED" />
              </linearGradient>
              <linearGradient id="hill2" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#7C3AED" />
                <stop offset="50%" stopColor="#6D28D9" />
                <stop offset="100%" stopColor="#4C1D95" />
              </linearGradient>
              <linearGradient id="hill3" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#4C1D95" />
                <stop offset="100%" stopColor="#312E81" />
              </linearGradient>
              <linearGradient id="water" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="rgba(139,92,246,0.3)" />
                <stop offset="50%" stopColor="rgba(76,29,149,0.5)" />
                <stop offset="100%" stopColor="#312E81" />
              </linearGradient>
            </defs>
            {/* Far hills — slow bob */}
            <g style={{ animation: "wave-bob-1 11s ease-in-out infinite" }}>
              <path d="M0,200 Q200,100 400,180 Q600,260 800,140 Q1000,60 1200,160 Q1350,220 1440,180 L1440,600 L0,600 Z" fill="url(#hill1)" opacity="0.6" />
            </g>
            {/* Mid hills — offset timing */}
            <g style={{ animation: "wave-bob-2 8.5s ease-in-out 1.2s infinite" }}>
              <path d="M0,300 Q180,200 360,280 Q540,380 720,240 Q900,160 1080,290 Q1260,360 1440,260 L1440,600 L0,600 Z" fill="url(#hill2)" opacity="0.8" />
            </g>
            {/* Front hills — slowest */}
            <g style={{ animation: "wave-bob-3 13s ease-in-out 2.5s infinite" }}>
              <path d="M0,380 Q240,300 480,360 Q720,440 960,340 Q1200,280 1440,350 L1440,600 L0,600 Z" fill="url(#hill3)" />
            </g>
            {/* Water reflection — reverse drift */}
            <g style={{ animation: "wave-bob-2 6.5s ease-in-out 0.7s infinite reverse" }}>
              <path d="M0,480 Q360,450 720,470 Q1080,490 1440,460 L1440,600 L0,600 Z" fill="url(#water)" opacity="0.7" />
            </g>
            {/* Shimmer lines on water */}
            <line x1="100" y1="510" x2="400" y2="505" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
            <line x1="500" y1="520" x2="900" y2="515" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            <line x1="1000" y1="505" x2="1300" y2="510" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
          </svg>

          {/* Atmospheric glow orbs */}
          <div style={{
            position: "absolute",
            top: "15%",
            left: "20%",
            width: "400px",
            height: "400px",
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(232,121,249,0.15) 0%, transparent 70%)",
            filter: "blur(60px)",
            zIndex: 0,
            animation: "orb-breathe 12s ease-in-out infinite",
          }} />
          <div style={{
            position: "absolute",
            top: "25%",
            right: "15%",
            width: "300px",
            height: "300px",
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(139,92,246,0.12) 0%, transparent 70%)",
            filter: "blur(50px)",
            zIndex: 0,
            animation: "orb-breathe-alt 14s ease-in-out infinite",
          }} />

          {/* ── Blockchain network graph overlay ── */}
          <svg
            viewBox="0 0 1440 500"
            preserveAspectRatio="xMidYMid slice"
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "58%",
              top: 0,
              zIndex: 2,
              pointerEvents: "none",
            }}
          >
            {/* Connection lines */}
            {networkLines.map(([x1, y1, x2, y2], i) => (
              <line
                key={i}
                x1={x1} y1={y1} x2={x2} y2={y2}
                stroke="rgba(168,85,247,0.22)"
                strokeWidth="0.9"
                style={{ animation: `node-line-pulse ${3.5 + (i % 4) * 0.8}s ease-in-out ${(i % 5) * 0.6}s infinite` }}
              />
            ))}
            {/* Node circles */}
            {networkNodes.map((node, i) => (
              <circle
                key={i}
                cx={node.cx} cy={node.cy} r={node.r}
                fill="rgba(168,85,247,0.8)"
                style={{ animation: `node-pulse ${node.dur}s ease-in-out ${node.delay}s infinite` }}
              />
            ))}
          </svg>
        </div>

        {/* Hero Content — Centered overlay */}
        <div
          style={{
            position: "relative",
            zIndex: 10,
            paddingTop: "120px",
            paddingBottom: "160px",
            paddingLeft: "clamp(24px, 5vw, 80px)",
            paddingRight: "clamp(24px, 5vw, 80px)",
            maxWidth: "750px",
          }}
        >
          {/* Sub-brand badge */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "14px",
              fontWeight: 400,
              color: "#0A0A0A",
              opacity: 0.7,
              borderRadius: "4px",
              border: "1px solid rgba(10,10,10,0.2)",
              padding: "2px 8px",
              marginBottom: "24px",
            }}
            className="animate-fade-in"
          >
            Powered by 0G Compute
          </div>

          {/* Hero Headline */}
          <h1 className="text-hero animate-fade-in-up" style={{ marginBottom: "24px" }}>
            The <span className="text-wireframe">Blockchain</span>
            <br />
            for AI Agents
          </h1>

          {/* Hidden SVG for wireframe pattern */}
          <svg width="0" height="0" style={{ position: "absolute" }}>
            <defs>
              <pattern id="wireframe-pattern" x="0" y="0" width="40" height="40" patternUnits="userSpaceOnUse">
                {/* Triangle mesh */}
                <line x1="0" y1="0" x2="20" y2="40" stroke="rgba(139,92,246,0.5)" strokeWidth="0.8" />
                <line x1="20" y1="40" x2="40" y2="0" stroke="rgba(139,92,246,0.5)" strokeWidth="0.8" />
                <line x1="0" y1="0" x2="40" y2="0" stroke="rgba(139,92,246,0.4)" strokeWidth="0.8" />
                <line x1="0" y1="40" x2="40" y2="40" stroke="rgba(139,92,246,0.3)" strokeWidth="0.8" />
                <line x1="0" y1="0" x2="0" y2="40" stroke="rgba(139,92,246,0.3)" strokeWidth="0.8" />
                <line x1="40" y1="0" x2="40" y2="40" stroke="rgba(139,92,246,0.3)" strokeWidth="0.8" />
                <line x1="20" y1="0" x2="0" y2="40" stroke="rgba(139,92,246,0.35)" strokeWidth="0.6" />
                <line x1="20" y1="0" x2="40" y2="40" stroke="rgba(139,92,246,0.35)" strokeWidth="0.6" />
                <line x1="0" y1="20" x2="40" y2="20" stroke="rgba(139,92,246,0.25)" strokeWidth="0.5" />
                {/* Nodes at intersections */}
                <circle cx="0" cy="0" r="1.5" fill="rgba(168,85,247,0.7)" />
                <circle cx="40" cy="0" r="1.5" fill="rgba(168,85,247,0.7)" />
                <circle cx="20" cy="40" r="1.5" fill="rgba(168,85,247,0.7)" />
                <circle cx="20" cy="0" r="1.2" fill="rgba(168,85,247,0.5)" />
                <circle cx="0" cy="40" r="1.5" fill="rgba(168,85,247,0.7)" />
                <circle cx="40" cy="40" r="1.5" fill="rgba(168,85,247,0.7)" />
                <circle cx="0" cy="20" r="1" fill="rgba(168,85,247,0.4)" />
                <circle cx="40" cy="20" r="1" fill="rgba(168,85,247,0.4)" />
              </pattern>
            </defs>
          </svg>

          {/* Hero subtitle */}
          <p
            className="animate-fade-in-up delay-200"
            style={{
              fontSize: "18px",
              fontWeight: 400,
              color: "rgba(10,10,10,0.75)",
              lineHeight: 1.6,
              maxWidth: "560px",
              marginBottom: "32px",
              letterSpacing: "-0.01em",
            }}
          >
            The decentralized AI operating system. Build, deploy, and scale
            autonomous agents with infinite throughput on-chain.
          </p>

          {/* Hero CTAs */}
          <div
            className="animate-fade-in-up delay-300"
            style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}
          >
            <Link href="/builder" className="btn-hero">
              Start Building
              <ArrowRight size={16} />
            </Link>
            <Link href="/docs" className="btn-hero-secondary">
              <BookOpen size={16} />
              Read Docs
            </Link>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════
          STATS SECTION — 2x2 Grid with hairline dividers
      ═══════════════════════════════════════════════ */}
      <section
        id="stats-section"
        ref={statSection.ref}
        style={{
          background: "#FFFFFF",
          paddingTop: "96px",
          paddingBottom: "96px",
        }}
      >
        <div className="container-main">
          {/* Section eyebrow */}
          <div
            className="pill-tag"
            style={{
              marginBottom: "32px",
              opacity: statSection.inView ? 1 : 0,
              transform: statSection.inView ? "translateY(0)" : "translateY(10px)",
              transition: "all 500ms cubic-bezier(0,0,0.2,1)",
            }}
          >
            <span className="pill-dot" />
            NETWORK METRICS
          </div>

          <h2
            className="text-headline"
            style={{
              maxWidth: "700px",
              marginBottom: "64px",
              opacity: statSection.inView ? 1 : 0,
              transform: statSection.inView ? "translateY(0)" : "translateY(20px)",
              transition: "all 600ms cubic-bezier(0,0,0.2,1) 100ms",
            }}
          >
            Built for scale.{" "}
            <span style={{ color: "#8B5CF6" }}>Proven in production.</span>
          </h2>

          {/* Stats Grid — 2x2 with dividers */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              border: "1px solid #E5E5E5",
              borderRadius: "0",
              overflow: "hidden",
            }}
          >
            {stats.map((stat, i) => (
              <div
                key={stat.label}
                id={`stat-${stat.label.toLowerCase().replace(/\s/g, "-")}`}
                style={{
                  padding: "48px 40px",
                  borderRight: i % 2 === 0 ? "1px solid #E5E5E5" : "none",
                  borderBottom: i < 2 ? "1px solid #E5E5E5" : "none",
                  textAlign: "left",
                  opacity: statSection.inView ? 1 : 0,
                  transform: statSection.inView ? "translateY(0)" : "translateY(20px)",
                  transition: `all 600ms cubic-bezier(0,0,0.2,1) ${200 + i * 100}ms`,
                }}
              >
                <div
                  className="text-stat-number"
                  style={{
                    fontWeight: stat.isIcon ? 300 : 400,
                    marginBottom: "8px",
                    animation: statSection.inView ? `count-pop 500ms cubic-bezier(0,0,0.2,1) ${200 + i * 100}ms both` : "none",
                  }}
                >
                  <CountUpNumber target={stat.number} inView={statSection.inView} />
                </div>
                <div className="text-stat-label">{stat.label}</div>
                <div className="text-stat-sublabel" style={{ marginTop: "4px" }}>
                  {stat.sublabel}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════
          FEATURES SECTION
      ═══════════════════════════════════════════════ */}
      <section
        id="features-section"
        ref={featureSection.ref}
        style={{
          background: "#FAFAFA",
          paddingTop: "96px",
          paddingBottom: "96px",
        }}
      >
        <div className="container-main">
          {/* Eyebrow */}
          <div
            className="pill-tag"
            style={{
              marginBottom: "32px",
              opacity: featureSection.inView ? 1 : 0,
              transform: featureSection.inView ? "translateY(0)" : "translateY(10px)",
              transition: "all 500ms cubic-bezier(0,0,0.2,1)",
            }}
          >
            <span className="pill-dot" />
            CORE INFRASTRUCTURE
          </div>

          <h2
            className="text-headline"
            style={{
              maxWidth: "800px",
              marginBottom: "20px",
              opacity: featureSection.inView ? 1 : 0,
              transform: featureSection.inView ? "translateY(0)" : "translateY(20px)",
              transition: "all 600ms cubic-bezier(0,0,0.2,1) 100ms",
            }}
          >
            Everything you need to build{" "}
            <span style={{ color: "#8B5CF6" }}>autonomous agents.</span>
          </h2>

          <p
            style={{
              fontSize: "18px",
              color: "#6B7280",
              lineHeight: 1.6,
              maxWidth: "560px",
              marginBottom: "64px",
              letterSpacing: "-0.01em",
              opacity: featureSection.inView ? 1 : 0,
              transform: featureSection.inView ? "translateY(0)" : "translateY(15px)",
              transition: "all 600ms cubic-bezier(0,0,0.2,1) 200ms",
            }}
          >
            Modular infrastructure designed for the next generation of AI applications — decentralized, verifiable, and composable.
          </p>

          {/* Features Grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: "24px",
            }}
          >
            {features.map((feature, i) => (
              <div
                key={feature.title}
                id={`feature-${feature.title.toLowerCase().replace(/\s/g, "-")}`}
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E5E5E5",
                  borderRadius: "16px",
                  padding: "36px 32px",
                  transition: "all 250ms cubic-bezier(0.4,0,0.2,1)",
                  cursor: "default",
                  opacity: featureSection.inView ? 1 : 0,
                  transform: featureSection.inView ? "translateY(0)" : "translateY(24px)",
                  transitionDelay: `${300 + i * 80}ms`,
                }}
                onMouseEnter={(e) => {
                  const el = e.currentTarget
                  el.style.borderColor = "#DDD6FE"
                  el.style.boxShadow = "0 4px 24px rgba(139,92,246,0.08)"
                  el.style.transform = "translateY(-2px)"
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget
                  el.style.borderColor = "#E5E5E5"
                  el.style.boxShadow = "none"
                  el.style.transform = "translateY(0)"
                }}
              >
                {/* Icon */}
                <div
                  style={{
                    width: "48px",
                    height: "48px",
                    borderRadius: "12px",
                    background: "#F3E8FF",
                    border: "1px solid #E9D5FF",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#7C3AED",
                    marginBottom: "20px",
                  }}
                >
                  {feature.icon}
                </div>

                <h3
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: "18px",
                    fontWeight: 600,
                    letterSpacing: "-0.02em",
                    color: "#0A0A0A",
                    marginBottom: "10px",
                  }}
                >
                  {feature.title}
                </h3>

                <p
                  style={{
                    fontSize: "15px",
                    color: "#6B7280",
                    lineHeight: 1.6,
                    letterSpacing: "-0.01em",
                  }}
                >
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════
          ECOSYSTEM SECTION
      ═══════════════════════════════════════════════ */}
      <section
        id="ecosystem-section"
        ref={ecosystemSection.ref}
        style={{
          background: "#FFFFFF",
          paddingTop: "96px",
          paddingBottom: "96px",
          borderTop: "1px solid #E5E5E5",
        }}
      >
        <div className="container-main" style={{ textAlign: "center" }}>
          <div
            className="pill-tag"
            style={{
              margin: "0 auto 32px auto",
              opacity: ecosystemSection.inView ? 1 : 0,
              transform: ecosystemSection.inView ? "translateY(0)" : "translateY(10px)",
              transition: "all 500ms cubic-bezier(0,0,0.2,1)",
            }}
          >
            <span className="pill-dot" />
            ECOSYSTEM
          </div>

          <h2
            className="text-headline"
            style={{
              maxWidth: "600px",
              margin: "0 auto 20px auto",
              opacity: ecosystemSection.inView ? 1 : 0,
              transform: ecosystemSection.inView ? "translateY(0)" : "translateY(20px)",
              transition: "all 600ms cubic-bezier(0,0,0.2,1) 100ms",
            }}
          >
            Trusted by <span style={{ color: "#8B5CF6" }}>builders.</span>
          </h2>

          <p
            style={{
              fontSize: "18px",
              color: "#6B7280",
              lineHeight: 1.6,
              maxWidth: "480px",
              margin: "0 auto 64px auto",
              letterSpacing: "-0.01em",
              opacity: ecosystemSection.inView ? 1 : 0,
              transform: ecosystemSection.inView ? "translateY(0)" : "translateY(15px)",
              transition: "all 600ms cubic-bezier(0,0,0.2,1) 200ms",
            }}
          >
            Integrated with the leading protocols and infrastructure providers in the space.
          </p>

          {/* Partner logos as badges */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "16px",
              flexWrap: "wrap",
              maxWidth: "800px",
              margin: "0 auto",
            }}
          >
            {partners.map((partner, i) => (
              <div
                key={partner}
                style={{
                  background: "#FFFFFF",
                  border: "1px solid #E5E5E5",
                  borderRadius: "999px",
                  padding: "10px 24px",
                  fontSize: "14px",
                  fontWeight: 500,
                  color: "#0A0A0A",
                  letterSpacing: "-0.01em",
                  transition: "all 250ms ease",
                  cursor: "default",
                  opacity: ecosystemSection.inView ? 1 : 0,
                  transform: ecosystemSection.inView ? "scale(1)" : "scale(0.9)",
                  transitionDelay: `${300 + i * 60}ms`,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = "#DDD6FE"
                  e.currentTarget.style.background = "#F3E8FF"
                  e.currentTarget.style.color = "#7C3AED"
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "#E5E5E5"
                  e.currentTarget.style.background = "#FFFFFF"
                  e.currentTarget.style.color = "#0A0A0A"
                }}
              >
                {partner}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════
          CTA SECTION
      ═══════════════════════════════════════════════ */}
      <section
        id="cta-section"
        ref={ctaSection.ref}
        style={{
          position: "relative",
          overflow: "hidden",
          background: "linear-gradient(135deg, #4C1D95 0%, #7C3AED 50%, #A855F7 100%)",
          paddingTop: "96px",
          paddingBottom: "96px",
        }}
      >
        {/* Subtle pattern overlay */}
        <div style={{
          position: "absolute",
          inset: 0,
          opacity: 0.05,
          backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)",
          backgroundSize: "40px 40px",
        }} />

        {/* Glow orbs */}
        <div style={{
          position: "absolute",
          top: "-30%",
          right: "-10%",
          width: "500px",
          height: "500px",
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(232,121,249,0.3) 0%, transparent 70%)",
          filter: "blur(80px)",
        }} />
        <div style={{
          position: "absolute",
          bottom: "-30%",
          left: "-10%",
          width: "400px",
          height: "400px",
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(139,92,246,0.3) 0%, transparent 70%)",
          filter: "blur(60px)",
        }} />

        <div className="container-main" style={{ position: "relative", zIndex: 1, textAlign: "center" }}>
          <h2
            style={{
              fontFamily: "var(--font-display)",
              fontSize: "clamp(36px, 5vw, 56px)",
              fontWeight: 700,
              lineHeight: 1.0,
              letterSpacing: "-0.03em",
              color: "#FFFFFF",
              marginBottom: "20px",
              opacity: ctaSection.inView ? 1 : 0,
              transform: ctaSection.inView ? "translateY(0)" : "translateY(20px)",
              transition: "all 600ms cubic-bezier(0,0,0.2,1)",
            }}
          >
            Start building the future.
          </h2>

          <p
            style={{
              fontSize: "18px",
              color: "rgba(255,255,255,0.75)",
              lineHeight: 1.6,
              maxWidth: "480px",
              margin: "0 auto 40px auto",
              letterSpacing: "-0.01em",
              opacity: ctaSection.inView ? 1 : 0,
              transform: ctaSection.inView ? "translateY(0)" : "translateY(15px)",
              transition: "all 600ms cubic-bezier(0,0,0.2,1) 100ms",
            }}
          >
            Deploy your first AI agent in minutes. No infrastructure setup, no vendor lock-in.
          </p>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "12px",
              flexWrap: "wrap",
              opacity: ctaSection.inView ? 1 : 0,
              transform: ctaSection.inView ? "translateY(0)" : "translateY(15px)",
              transition: "all 600ms cubic-bezier(0,0,0.2,1) 200ms",
            }}
          >
            <Link href="/builder" className="btn-hero">
              Launch App
              <ArrowRight size={16} />
            </Link>
            <Link
              href="https://github.com"
              className="btn-hero-secondary"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Github size={16} />
              View on GitHub
            </Link>
          </div>
        </div>
      </section>

      {/* ═══════════════════════════════════════════════
          FOOTER
      ═══════════════════════════════════════════════ */}
      <footer
        id="footer"
        style={{
          background: "#FAFAFA",
          borderTop: "1px solid #E5E5E5",
          paddingTop: "64px",
          paddingBottom: "32px",
        }}
      >
        <div className="container-main">
          {/* Footer grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "2fr 1fr 1fr 1fr",
              gap: "48px",
              marginBottom: "64px",
            }}
          >
            {/* Brand col */}
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  marginBottom: "16px",
                }}
              >
                <div
                  style={{
                    width: "32px",
                    height: "32px",
                    borderRadius: "50%",
                    background: "#0A0A0A",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#FFFFFF",
                    fontSize: "13px",
                    fontWeight: 700,
                  }}
                >
                  ØG
                </div>
                <span
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: "18px",
                    fontWeight: 600,
                    letterSpacing: "-0.02em",
                    color: "#0A0A0A",
                  }}
                >
                  AgentSetu
                </span>
              </div>
              <p
                style={{
                  fontSize: "14px",
                  color: "#6B7280",
                  lineHeight: 1.6,
                  maxWidth: "280px",
                }}
              >
                The blockchain for AI agents. Build, deploy, and scale autonomous agents with infinite throughput.
              </p>
            </div>

            {/* Product */}
            <div>
              <h4
                style={{
                  fontSize: "11px",
                  fontWeight: 500,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase" as const,
                  color: "#9CA3AF",
                  marginBottom: "16px",
                }}
              >
                PRODUCT
              </h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {["Builder", "Library", "Marketplace", "Run"].map((item) => (
                  <Link
                    key={item}
                    href={`/${item.toLowerCase()}`}
                    style={{
                      fontSize: "14px",
                      color: "#6B7280",
                      textDecoration: "none",
                      transition: "color 150ms ease",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = "#0A0A0A")}
                    onMouseLeave={(e) => (e.currentTarget.style.color = "#6B7280")}
                  >
                    {item}
                  </Link>
                ))}
              </div>
            </div>

            {/* Resources */}
            <div>
              <h4
                style={{
                  fontSize: "11px",
                  fontWeight: 500,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase" as const,
                  color: "#9CA3AF",
                  marginBottom: "16px",
                }}
              >
                RESOURCES
              </h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {["Documentation", "Examples", "Blog", "Changelog"].map((item) => (
                  <Link
                    key={item}
                    href={`/${item.toLowerCase()}`}
                    style={{
                      fontSize: "14px",
                      color: "#6B7280",
                      textDecoration: "none",
                      transition: "color 150ms ease",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = "#0A0A0A")}
                    onMouseLeave={(e) => (e.currentTarget.style.color = "#6B7280")}
                  >
                    {item}
                  </Link>
                ))}
              </div>
            </div>

            {/* Community */}
            <div>
              <h4
                style={{
                  fontSize: "11px",
                  fontWeight: 500,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase" as const,
                  color: "#9CA3AF",
                  marginBottom: "16px",
                }}
              >
                COMMUNITY
              </h4>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {["Discord", "Twitter", "GitHub", "Telegram"].map((item) => (
                  <Link
                    key={item}
                    href="#"
                    style={{
                      fontSize: "14px",
                      color: "#6B7280",
                      textDecoration: "none",
                      transition: "color 150ms ease",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.color = "#0A0A0A")}
                    onMouseLeave={(e) => (e.currentTarget.style.color = "#6B7280")}
                  >
                    {item}
                    <ArrowUpRight size={12} />
                  </Link>
                ))}
              </div>
            </div>
          </div>

          {/* Divider */}
          <hr className="divider-hairline" />

          {/* Bottom bar */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              paddingTop: "24px",
              fontSize: "13px",
              color: "#9CA3AF",
            }}
          >
            <span>© 2026 ØG.AI · AgentSetu. All rights reserved.</span>
            <div style={{ display: "flex", gap: "24px" }}>
              <Link
                href="#"
                style={{ color: "#9CA3AF", textDecoration: "none", transition: "color 150ms ease" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "#6B7280")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "#9CA3AF")}
              >
                Privacy
              </Link>
              <Link
                href="#"
                style={{ color: "#9CA3AF", textDecoration: "none", transition: "color 150ms ease" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "#6B7280")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "#9CA3AF")}
              >
                Terms
              </Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
