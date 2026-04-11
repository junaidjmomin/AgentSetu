import Link from "next/link"
import { ArrowLeft } from "lucide-react"

export default function DocsPage() {
  return (
    <div className="min-h-screen" style={{ background: "#FAFAFA" }}>
      <nav
        className="px-6 py-4 flex items-center gap-3"
        style={{
          background: "linear-gradient(135deg, #4C1D95 0%, #7C3AED 60%, #A855F7 100%)",
          borderBottom: "1px solid rgba(139,92,246,0.3)",
        }}
      >
        <Link href="/" className="flex items-center gap-1.5 text-sm text-purple-200 hover:text-white transition-colors">
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </Link>
        <span className="text-purple-300">/</span>
        <span className="text-sm font-medium text-white">Docs</span>
      </nav>

      <main className="max-w-2xl mx-auto px-6 py-12 space-y-12">
        <div>
          <h1 className="text-3xl font-semibold mb-2" style={{ color: "#4C1D95" }}>AgentSpec</h1>
          <p className="text-gray-500 leading-relaxed">
            An AgentSpec is a JSON document that fully defines an AI agent — its persona, policy,
            and model. The builder assembles this spec from your form inputs and sends it to the
            ADK runtime on every message.
          </p>
        </div>

        <DocSection title="Top-level fields">
          <FieldTable rows={[
            ["name", "string", "Display name for the agent. Used as the ADK agent identifier."],
            ["description", "string", "Short description (informational only)."],
            ["tags", "string[]", "Arbitrary labels for categorisation."],
            ["prompt", "string", "The system prompt. This is the core instruction that shapes all agent behaviour."],
            ["policy", "PolicyToggles", "Behavioural flags appended as instructions to the system prompt."],
            ["model_choice", "string", "Model identifier. Passed for audit; runtime always uses the configured default model."],
          ]} />
        </DocSection>

        <DocSection title="PolicyToggles">
          <FieldTable rows={[
            ["ask_clarifying_questions", "boolean", 'Appends: "Ask up to 2 clarifying questions before answering if the request is ambiguous."'],
            ["refuse_to_guess", "boolean", 'Appends: "If unsure, say so explicitly and ask for the required information."'],
            ["output_format", '"plain" | "bullets" | "json"', 'plain: prose. bullets: appends bullet-point instruction. json: appends "output valid JSON only".'],
            ["temperature", "number (0–2)", "Sampling temperature passed to LiteLLM. Lower = more deterministic."],
            ["max_output_tokens", "number (1–8192)", "Token limit passed to LiteLLM. Builder and runtime default to 2048."],
          ]} />
        </DocSection>

        <DocSection title="Full example">
          <pre className="text-xs font-mono leading-relaxed p-4 overflow-x-auto rounded-lg" style={{ background: "#F3E8FF", border: "1px solid #E9D5FF", color: "#4C1D95" }}>
{`{
  "name": "Pitch Coach",
  "description": "Crafts compelling pitches and slide outlines.",
  "tags": ["pitch", "startup", "writing"],
  "prompt": "You are a brutally effective pitch coach. Enforce structure, challenge vague ideas, and produce concise slide outlines and hook statements. Keep responses tight and actionable.",
  "policy": {
    "ask_clarifying_questions": true,
    "refuse_to_guess": false,
    "output_format": "bullets",
    "temperature": 0.7,
    "max_output_tokens": 2048
  },
  "model_choice": "openai/qwen/qwen-2.5-7b-instruct"
}`}
          </pre>
        </DocSection>

        <DocSection title="How policy enforcement works">
          <p className="text-sm text-gray-600 leading-relaxed">
            Policy flags are <strong>prompt-level</strong> — they append short instruction sentences to the system
            prompt before the agent runs. The model is not hard-constrained, but a well-written base prompt combined
            with these flags reliably shapes the output.
          </p>
          <div className="mt-4 space-y-2">
            {[
              ["ask_clarifying_questions: true", '"Ask up to 2 clarifying questions before answering if the request is ambiguous or under-specified."'],
              ["refuse_to_guess: true", '"If you are unsure or lack sufficient information, say so explicitly and ask for the required information."'],
              ['output_format: "json"', '"Output valid JSON only. Do not include any text outside the JSON."'],
              ['output_format: "bullets"', '"Use bullet points for your response."'],
            ].map(([flag, instruction]) => (
              <div key={flag} className="rounded-md p-3 space-y-1" style={{ border: "1px solid #E9D5FF", background: "#FFFFFF" }}>
                <code className="text-xs font-mono" style={{ color: "#7C3AED" }}>{flag}</code>
                <p className="text-xs text-gray-500 leading-relaxed">Appends: <em>{instruction}</em></p>
              </div>
            ))}
          </div>
        </DocSection>

        <DocSection title="API routes">
          <div className="space-y-3">
            <RouteDoc method="POST" path="/api/run" description="Forwards the RunRequest to the Python ADK service and returns the agent response.">
              <pre className="text-xs font-mono p-3 rounded mt-2" style={{ background: "#F3E8FF", border: "1px solid #E9D5FF", color: "#4C1D95" }}>
{`// Request
{ "spec": AgentSpec, "message": string, "session_id"?: string }

// Response
{ "answer": string, "session_id": string }

// Error
{ "error": string, "detail": string }`}
              </pre>
            </RouteDoc>
          </div>
        </DocSection>

        <div className="flex gap-3 pt-4" style={{ borderTop: "1px solid #EDE9FE" }}>
          <Link href="/builder" className="text-sm text-white px-4 py-2 rounded-md transition-colors" style={{ background: "#7C3AED" }}>
            Open Builder
          </Link>
          <Link href="/examples" className="text-sm px-4 py-2 rounded-md transition-colors hover:bg-purple-50" style={{ border: "1px solid #DDD6FE", color: "#7C3AED" }}>
            Browse Examples
          </Link>
        </div>
      </main>
    </div>
  )
}

function DocSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-semibold pb-2" style={{ color: "#4C1D95", borderBottom: "1px solid #EDE9FE" }}>{title}</h2>
      {children}
    </section>
  )
}

function FieldTable({ rows }: { rows: [string, string, string][] }) {
  return (
    <div className="rounded-lg overflow-hidden" style={{ border: "1px solid #E9D5FF" }}>
      <table className="w-full text-sm">
        <thead>
          <tr style={{ background: "#F3E8FF", borderBottom: "1px solid #E9D5FF" }}>
            <th className="text-left px-4 py-2 text-xs font-medium" style={{ color: "#7C3AED" }}>Field</th>
            <th className="text-left px-4 py-2 text-xs font-medium" style={{ color: "#7C3AED" }}>Type</th>
            <th className="text-left px-4 py-2 text-xs font-medium" style={{ color: "#7C3AED" }}>Description</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([field, type, desc]) => (
            <tr key={field} className="hover:bg-purple-50 transition-colors" style={{ borderBottom: "1px solid #EDE9FE" }}>
              <td className="px-4 py-2.5 font-mono text-xs" style={{ color: "#4C1D95" }}>{field}</td>
              <td className="px-4 py-2.5 font-mono text-xs text-gray-500 whitespace-nowrap">{type}</td>
              <td className="px-4 py-2.5 text-xs text-gray-600 leading-relaxed">{desc}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function RouteDoc({ method, path, description, children }: {
  method: string; path: string; description: string; children?: React.ReactNode
}) {
  return (
    <div className="rounded-lg p-4 space-y-1" style={{ border: "1px solid #E9D5FF", background: "#FFFFFF" }}>
      <div className="flex items-center gap-2">
        <span className="text-xs font-mono font-semibold text-white px-1.5 py-0.5 rounded" style={{ background: "#7C3AED" }}>{method}</span>
        <code className="text-sm font-mono" style={{ color: "#4C1D95" }}>{path}</code>
      </div>
      <p className="text-sm text-gray-500">{description}</p>
      {children}
    </div>
  )
}
