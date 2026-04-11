"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { Bell } from "lucide-react"

const navItems = [
  { label: "Build", href: "/builder", active: false },
  { label: "Library", href: "/library", active: false },
  { label: "Run", href: "/run", active: false },
  { label: "Docs", href: "/docs", active: false },
  { label: "Marketplace", href: "/marketplace", active: false },
]

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [activeIndex, setActiveIndex] = useState<number | null>(null)

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20)
    window.addEventListener("scroll", handleScroll, { passive: true })
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  return (
    <nav
      id="main-navbar"
      style={{
        position: "fixed",
        top: scrolled ? "12px" : "20px",
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 100,
        display: "flex",
        alignItems: "center",
        gap: "32px",
        background: scrolled ? "rgba(255, 255, 255, 0.92)" : "rgba(255, 255, 255, 0.85)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
        borderRadius: "999px",
        border: "1px solid rgba(0,0,0,0.08)",
        padding: "8px 20px",
        boxShadow: scrolled
          ? "0 4px 20px rgba(0,0,0,0.1)"
          : "0 2px 12px rgba(0,0,0,0.06)",
        transition: "all 300ms cubic-bezier(0.4, 0, 0.2, 1)",
        width: "fit-content",
      }}
    >
      {/* Logo */}
      <Link
        href="/"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "10px",
          textDecoration: "none",
          color: "#0A0A0A",
        }}
      >
        <div
          style={{
            width: "28px",
            height: "28px",
            borderRadius: "50%",
            background: "#0A0A0A",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#FFFFFF",
            fontSize: "14px",
            fontWeight: 700,
            letterSpacing: "-0.02em",
          }}
        >
          ØG
        </div>
        <span
          style={{
            fontFamily: "var(--font-display)",
            fontSize: "16px",
            fontWeight: 500,
            letterSpacing: "-0.02em",
          }}
        >
          AgentSetu
        </span>
      </Link>

      {/* Nav Items */}
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        {navItems.map((item, i) => (
          <Link
            key={item.label}
            href={item.href}
            id={`nav-${item.label.toLowerCase()}`}
            onMouseEnter={() => setActiveIndex(i)}
            onMouseLeave={() => setActiveIndex(null)}
            style={{
              fontFamily: "var(--font-ui)",
              fontSize: "15px",
              fontWeight: activeIndex === i ? 600 : 400,
              letterSpacing: "0em",
              color: "#0A0A0A",
              textDecoration: "none",
              padding: "6px 16px",
              borderRadius: "999px",
              background: activeIndex === i ? "#FFFFFF" : "transparent",
              boxShadow: activeIndex === i ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
              transition: "all 150ms ease",
            }}
          >
            {item.label}
          </Link>
        ))}
      </div>

      {/* Right Actions */}
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <Link
          href="/builder"
          className="btn-primary"
          style={{
            padding: "8px 18px",
            fontSize: "13px",
          }}
        >
          Launch App
        </Link>
      </div>
    </nav>
  )
}
