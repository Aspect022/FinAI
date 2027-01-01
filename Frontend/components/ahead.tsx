"use client"

import { useMemo, useState } from "react"
import { balanceOf, fullWeeks, lookAhead, safeToSpend, usualPerDay, WEEKS_NEEDED } from "@/lib/plan.ts"
import { rupees } from "@/lib/words.ts"
import { useBook } from "./book.tsx"

const W = 900
const H = 340
const LEFT = 74
const BOTTOM = 34

export function Ahead() {
  const { book, now, t } = useBook()
  const usual = usualPerDay(fullWeeks(book.entries, now).slice(-12))
  const safe = safeToSpend(book, now).perDay
  const [spend, setSpend] = useState<number>()
  const perDay = spend ?? usual
  const ahead = useMemo(() => lookAhead(book, now, perDay), [book, now, perDay])
  const top = Math.max(600, Math.ceil((Math.max(usual, safe) * 2.5) / 100) * 100)

  if (!ahead)
    return (
      <main>
        <section>
          <h1>{t.ahead.title}</h1>
          <p>{t.ahead.few(WEEKS_NEEDED)}</p>
        </section>
      </main>
    )

  const start = balanceOf(book)
  const lines = { good: [start, ...ahead.good], middle: [start, ...ahead.middle], bad: [start, ...ahead.bad] }
  const all = [...lines.good, ...lines.bad, 0]
  const max = Math.max(...all)
  const min = Math.min(...all)
  const x = (i: number) => LEFT + (i / 12) * (W - LEFT - 12)
  const y = (v: number) => 12 + ((max - v) / (max - min || 1)) * (H - BOTTOM - 12)
  const path = (v: number[]) => v.map((n, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join("")
  const step = [1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000].find((s) => (max - min) / s <= 5) ?? 500000
  const marks = []
  for (let v = Math.ceil(min / step) * step; v <= max; v += step) marks.push(v)
  const share = ahead.fine / ahead.runs

  return (
    <main>
      <section className="panel" data-mood={share >= 0.9 ? "fine" : share >= 0.5 ? "tight" : "bad"}>
        <h1>{t.ahead.title}</h1>
        <p className="big wordy">{t.ahead.fine(ahead.fine.toLocaleString("en-IN"), ahead.runs.toLocaleString("en-IN"))}</p>
        {ahead.troubleWeek && <p>{t.ahead.trouble(ahead.troubleWeek)}</p>}
        <div className="slide">
          <label htmlFor="spend">{t.ahead.spend}</label>
          <output htmlFor="spend">{rupees(perDay)}</output>
          <input id="spend" type="range" min={0} max={top} step={10} value={perDay} onChange={(e) => setSpend(Number(e.target.value))} />
        </div>
        <p className="line">
          {t.ahead.usual(rupees(usual))} <button onClick={() => setSpend(safe)}>{t.ahead.safe(rupees(safe))}</button>
        </p>
      </section>
      <section>
        <figure className="chart">
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.ahead.chart}>
            {marks.map((v) => (
              <g key={v}>
                <line x1={LEFT} x2={W - 12} y1={y(v)} y2={y(v)} className={v ? "grid" : "zero"} />
                <text x={LEFT - 10} y={y(v) + 5} textAnchor="end">
                  {rupees(v)}
                </text>
              </g>
            ))}
            <path className="band" d={`${path(lines.good)}${lines.bad.map((n, i) => [n, i] as const).reverse().map(([n, i]) => `L${x(i).toFixed(1)} ${y(n).toFixed(1)}`).join("")}Z`} />
            <path className="good" d={path(lines.good)} />
            <path className="bad" d={path(lines.bad)} />
            <path className="middle" d={path(lines.middle)} />
            {[2, 4, 6, 8, 10, 12].map((w) => (
              <text key={w} x={x(w)} y={H - 8} textAnchor={w === 12 ? "end" : "middle"}>
                {t.ahead.week} {w}
              </text>
            ))}
          </svg>
          <figcaption>
            {(["good", "middle", "bad"] as const).map((k) => (
              <span key={k} data-line={k}>
                {t.ahead[k]}: {lines[k][12] < 0 ? t.ahead.out : rupees(lines[k][12])}
              </span>
            ))}
          </figcaption>
        </figure>
        <p>{t.ahead.how}</p>
      </section>
    </main>
  )
}
