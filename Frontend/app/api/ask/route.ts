import { MAX_QUESTION, systemFor, unknownAmounts } from "@/lib/ask.ts"

export const maxDuration = 60

// Any service with the OpenAI chat format works. Gemini is the default.
const URL_BASE = process.env.AI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai"
const KEY = process.env.AI_API_KEY || process.env.GEMINI_API_KEY
const MODEL = process.env.AI_MODEL || "gemini-helium"

// A small limit per visitor, so one person cannot use up the key. It resets when the server restarts.
const calls = new Map<string, number[]>()
function allowed(who: string) {
  const recent = (calls.get(who) ?? []).filter((t) => Date.now() - t < 3_600_000)
  if (recent.length >= 20) return false
  if (calls.size > 5000) calls.clear()
  calls.set(who, [...recent, Date.now()])
  return true
}

export async function GET() {
  return Response.json({ live: Boolean(KEY) })
}

export async function POST(request: Request) {
  if (!KEY) return Response.json({ error: "Questions need an AI key, and this copy does not have one." }, { status: 503 })
  const body = await request.text()
  let question: unknown, facts: unknown, lang: unknown
  try {
    if (body.length > 8_000) throw new Error()
    ;({ question, facts, lang } = JSON.parse(body))
  } catch {
    return Response.json({ error: "The question could not be read." }, { status: 400 })
  }
  if (typeof question !== "string" || !question.trim() || question.length > MAX_QUESTION || !facts || typeof facts !== "object")
    return Response.json({ error: "Write a question of up to 300 characters." }, { status: 400 })
  if (!allowed(request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local"))
    return Response.json({ error: "You have asked a lot this hour. Try again later." }, { status: 429 })

  const messages = [
    { role: "system", content: systemFor(lang === "hi" ? "hi" : "en") },
    { role: "user", content: `Facts:\n${JSON.stringify(facts)}\n\nQuestion: ${question}` },
  ]
  // One more try if the answer contains an amount that the app never worked out.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(`${URL_BASE}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${KEY}` },
        body: JSON.stringify({ model: MODEL, messages, max_tokens: 1000, ...(!process.env.AI_BASE_URL && { reasoning_effort: "minimal" }) }),
        signal: AbortSignal.timeout(25_000),
      })
      if (response.status === 429) return Response.json({ error: "The AI service is busy. Wait a minute and try again." }, { status: 429 })
      if (!response.ok) throw new Error(`AI service answered ${response.status}`)
      const answer = (await response.json()).choices?.[0]?.message?.content?.trim()
      if (!answer) throw new Error("empty answer")
      const unknown = unknownAmounts(answer, facts, question)
      if (!unknown.length) return Response.json({ answer: answer.slice(0, 900) })
      console.error("[ask] amounts that are not in the facts:", unknown)
      messages.push({ role: "assistant", content: answer }, { role: "user", content: `These amounts are not in the facts: ${unknown.join(", ")}. Answer again without them.` })
    } catch (e) {
      console.error("[ask]", e instanceof Error ? e.message : e)
    }
  }
  return Response.json({ error: "There was no answer that matched your numbers. Try asking in another way." }, { status: 502 })
}
