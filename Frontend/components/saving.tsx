"use client"

import { useEffect, useMemo, useState } from "react"
import { everyPeriod, saveMonthly, type MonthPrice } from "@/lib/funds.ts"
import { rupees, showMonth } from "@/lib/words.ts"
import { useBook } from "./book.tsx"

interface Fund {
  code: number
  name: string
  prices: MonthPrice[]
}
const FUNDS = [
  { code: 120716, key: "shares" },
  { code: 119132, key: "gold" },
  { code: 119861, key: "cash" },
] as const
const W = 900
const H = 320
const LEFT = 84
const BOTTOM = 34

export function Saving() {
  const { lang, t } = useBook()
  const [code, setCode] = useState<number>(FUNDS[0].code)
  const [funds, setFunds] = useState<Record<number, Fund>>({})
  const [problem, setProblem] = useState(false)
  const [amount, setAmount] = useState(500)
  const [years, setYears] = useState(5)
  const [query, setQuery] = useState("")
  const [found, setFound] = useState<{ code: number; name: string }[]>()

  useEffect(() => {
    if (funds[code]) return
    let here = true
    setProblem(false)
    fetch(`/api/fund?code=${code}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((f: Fund) => here && setFunds((all) => ({ ...all, [code]: f })))
      .catch(() => here && setProblem(true))
    return () => void (here = false)
  }, [code, funds])

  const fund = funds[code]
  const months = years * 12
  const result = useMemo(() => {
    if (!fund || fund.prices.length <= months) return
    return { ...saveMonthly(fund.prices, fund.prices.length - 1 - months, months, amount), periods: everyPeriod(fund.prices, months)! }
  }, [fund, months, amount])

  const search = async () => {
    setFound(undefined)
    const reply = await fetch(`/api/fund?q=${encodeURIComponent(query)}`).catch(() => null)
    if (reply?.ok) setFound(await reply.json())
    else setProblem(true)
  }

  return (
    <main>
      <section className="panel">
        <h1>{t.saving.title}</h1>
        <p>{t.saving.text}</p>
        <div className="picks" role="group" aria-label={t.saving.title}>
          {FUNDS.map((f) => (
            <button key={f.code} aria-pressed={code === f.code} onClick={() => setCode(f.code)}>
              {t.saving.funds[f.key]}
            </button>
          ))}
        </div>
        <div className="slide">
          <label htmlFor="amount">{t.saving.amount}</label>
          <output htmlFor="amount">{rupees(amount)}</output>
          <input id="amount" type="range" min={100} max={5000} step={100} value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
        </div>
        <div className="picks" role="group" aria-label={t.saving.years}>
          {[1, 3, 5, 10].map((y) => (
            <button key={y} aria-pressed={years === y} onClick={() => setYears(y)}>
              {t.saving.yearsN(y)}
            </button>
          ))}
        </div>
      </section>

      <section aria-live="polite">
        {fund && <h2>{fund.name}</h2>}
        {problem && !fund ? <p className="problem">{t.saving.bad}</p> : !fund ? <p>{t.saving.wait}</p> : !result ? <p>{t.saving.young}</p> : (
          <>
            <dl className="sums">
              <div>
                <dt>{t.saving.put}</dt>
                <dd>{rupees(result.putIn)}</dd>
              </div>
              <div>
                <dt>{t.saving.worth(showMonth(fund.prices[fund.prices.length - 1].month, lang))}</dt>
                <dd>{rupees(result.worth)}</dd>
              </div>
            </dl>
            <Lines line={result.line} put={t.saving.put} worth={fund.name} lang={lang} />
            <p className="lead">
              {t.saving.any(result.periods.count, t.saving.yearsN(years), showMonth(fund.prices[0].month, lang))}{" "}
              <strong>{t.saving.lost(result.periods.lost, result.periods.count)}</strong>{" "}
              {t.saving.worst(rupees(result.periods.worst), showMonth(result.periods.worstFrom, lang))}
            </p>
          </>
        )}
        <p>{t.saving.advice}</p>
        <p className="small">{t.saving.source}</p>
      </section>

      <section>
        <h2>{t.saving.search}</h2>
        <form
          className="line"
          onSubmit={(e) => {
            e.preventDefault()
            search()
          }}
        >
          <input aria-label={t.saving.search} required minLength={3} maxLength={60} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nifty Next 50" />
          <button className="main">{t.saving.find}</button>
        </form>
        {found && !found.length && <p>{t.saving.nothing}</p>}
        <ul className="ideas">
          {found?.map((f) => (
            <li key={f.code}>
              <button
                aria-pressed={code === f.code}
                onClick={() => {
                  setCode(f.code)
                  scrollTo({ top: 0, behavior: "smooth" })
                }}
              >
                {f.name}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}

function Lines({ line, put, worth, lang }: { line: { month: string; putIn: number; worth: number }[]; put: string; worth: string; lang: "en" | "hi" }) {
  const max = Math.max(...line.map((l) => Math.max(l.worth, l.putIn)))
  const x = (i: number) => LEFT + (i / (line.length - 1)) * (W - LEFT - 12)
  const y = (v: number) => 12 + (1 - v / max) * (H - BOTTOM - 12)
  const path = (key: "putIn" | "worth") => line.map((l, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(l[key]).toFixed(1)}`).join("")
  const step = [500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000].find((s) => max / s <= 5) ?? 1000000
  const marks = Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step)
  const dates = [0, Math.round((line.length - 1) / 2), line.length - 1]
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${put}: ${rupees(line[line.length - 1].putIn)}. ${worth}: ${rupees(line[line.length - 1].worth)}`}>
        {marks.map((v) => (
          <g key={v}>
            <line x1={LEFT} x2={W - 12} y1={y(v)} y2={y(v)} className={v ? "grid" : "zero"} />
            <text x={LEFT - 10} y={y(v) + 5} textAnchor="end">
              {rupees(v)}
            </text>
          </g>
        ))}
        <path className="put" d={path("putIn")} />
        <path className="middle" d={path("worth")} />
        {dates.map((i, k) => (
          <text key={i} x={x(i)} y={H - 8} textAnchor={["start", "middle", "end"][k] as "start"}>
            {showMonth(line[i].month, lang)}
          </text>
        ))}
      </svg>
      <figcaption>
        <span data-line="middle">{worth}</span>
        <span data-line="put">{put}</span>
      </figcaption>
    </figure>
  )
}
