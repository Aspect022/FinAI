import { monthly } from "@/lib/funds.ts"

/** The price service sometimes hangs on one request and answers the next at once. */
async function ask(path: string, keep: number): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(`${SOURCE}${path}`, { next: { revalidate: keep }, signal: AbortSignal.timeout(9_000) })
      if (response.ok) return response
      throw new Error(`source answered ${response.status}`)
    } catch (e) {
      if (attempt === 1) throw e
    }
  }
}

const SOURCE = "https://api.mfapi.in/mf"

/** ?q=name finds funds. ?code=123 gives one price per month. The answers are kept for some hours. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams
  const code = query.get("code")
  const q = query.get("q")?.trim().slice(0, 60)
  try {
    if (code && /^\d{1,7}$/.test(code)) {
      const response = await ask(`/${code}`, 43_200)
      const { meta, data } = await response.json()
      if (!meta?.scheme_name || !data?.length) return Response.json({ error: "not found" }, { status: 404 })
      return Response.json({ code: Number(code), name: meta.scheme_name, prices: monthly(data) }, { headers: { "Cache-Control": "public, s-maxage=43200" } })
    }
    if (q) {
      // Direct growth plans only: one line per fund, without the seller's commission.
      const response = await ask(`/search?q=${encodeURIComponent(`${q} direct growth`)}`, 86_400)
      const found: { schemeCode: number; schemeName: string }[] = await response.json()
      return Response.json(found.slice(0, 8).map((f) => ({ code: f.schemeCode, name: f.schemeName })))
    }
    return Response.json({ error: "Give a code or a name." }, { status: 400 })
  } catch (e) {
    console.error("[fund]", e instanceof Error ? e.message : e)
    return Response.json({ error: "The price service did not answer." }, { status: 502 })
  }
}
