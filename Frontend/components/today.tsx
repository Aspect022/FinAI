"use client"

import { useEffect, useState } from "react"
import { factsFor, MAX_QUESTION } from "@/lib/ask.ts"
import { isKnown, readMessages, worthChecking, type ReadLine } from "@/lib/messages.ts"
import { findRepeats, fullWeeks, LISTED, quantile, safeToSpend, toDay, WEEKS_NEEDED } from "@/lib/plan.ts"
import { SAMPLE_MESSAGES } from "@/lib/sample.ts"
import { rupees, showDay } from "@/lib/words.ts"
import { useBook } from "./book.tsx"

export function Today() {
  return (
    <main>
      <Safe />
      <div className="columns">
        <AddPayments />
        <Bills />
      </div>
      <Weeks />
      <div className="columns">
        <Payments />
        <Ask />
      </div>
    </main>
  )
}

function Safe() {
  const { book, now, lang, t, setMoneyNow } = useBook()
  const safe = safeToSpend(book, now)
  const [edit, setEdit] = useState<string>()
  return (
    <section className="panel">
      <h1>{t.safe.title}</h1>
      <p className="big">{rupees(safe.perDay)}</p>
      {safe.perDay > 0 && <p className="until">{t.safe.until(showDay(safe.until, lang))}</p>}
      <p>
        {safe.short > 0
          ? t.safe.short(rupees(safe.short), safe.tight?.name ?? safe.due[0]?.name)
          : safe.tight && t.safe.tight(safe.tight.name, showDay(safe.tight.day, lang))}{" "}
        {safe.weeks < WEEKS_NEEDED ? t.safe.few(WEEKS_NEEDED) : safe.perDay > 0 ? t.safe.lasts(safe.weeks) : !safe.short && t.safe.none}
      </p>
      {edit === undefined ? (
        <p className="have">
          {t.safe.have} <strong>{rupees(safe.balance)}</strong> <button onClick={() => setEdit(String(Math.round(safe.balance)))}>{t.safe.change}</button>
        </p>
      ) : (
        <form
          className="line"
          onSubmit={(e) => {
            e.preventDefault()
            setMoneyNow(Number(edit) || 0)
            setEdit(undefined)
          }}
        >
          <label htmlFor="now">{t.safe.have}</label>
          <span className="rupee">
            <input id="now" type="number" inputMode="decimal" step="any" required autoFocus value={edit} onChange={(e) => setEdit(e.target.value)} />
          </span>
          <button className="main">{t.safe.save}</button>
        </form>
      )}
    </section>
  )
}

function AddPayments() {
  const { book, now, lang, t, add } = useBook()
  const [text, setText] = useState("")
  const [lines, setLines] = useState<ReadLine[]>()
  const ready = lines?.filter((l) => l.entry && !isKnown(l.entry, book.entries)) ?? []
  const change = (i: number, next?: ReadLine) => setLines((all) => all!.flatMap((l, k) => (k === i ? (next ? [next] : []) : [l])))

  return (
    <section>
      <h2>{t.add.title}</h2>
      {lines ? (
        <>
          <p>{t.add.check}</p>
          <ul className="check">
            {lines.map((line, i) => {
              const { entry } = line
              if (!entry || isKnown(entry, book.entries))
                return (
                  <li key={i} className="left">
                    <span className="what">{entry?.what ?? line.text.slice(0, 60)}</span>
                    <span>{entry ? t.add.known : t.add.skipped[line.skipped!]}</span>
                  </li>
                )
              const isIn = entry.amount > 0
              return (
                <li key={i}>
                  <span className="what">
                    {entry.what}
                    <small>
                      {showDay(toDay(entry.date), lang)}, {t.kinds[entry.kind]}
                    </small>
                    {worthChecking(line) && <small className="look">{t.add.look}</small>}
                  </span>
                  <span className={isIn ? "amount in" : "amount"}>{rupees(Math.abs(entry.amount))}</span>
                  <button aria-label={t.add.flip(entry.what)} className="flip" data-in={isIn} onClick={() => change(i, { ...line, entry: { ...entry, amount: -entry.amount } })}>
                    {isIn ? t.add.in : t.add.out}
                  </button>
                  <button aria-label={t.add.drop(entry.what)} className="x" onClick={() => change(i)}>
                    ×
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="line">
            <button
              className="main"
              disabled={!ready.length}
              onClick={() => {
                add(ready.map((l) => l.entry!))
                setLines(undefined)
                setText("")
              }}
            >
              {t.add.save(ready.length)}
            </button>
            <button className="plain" onClick={() => setLines(undefined)}>
              {t.add.cancel}
            </button>
          </div>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setLines(readMessages(text, now))
          }}
        >
          <label htmlFor="messages">{t.add.label}</label>
          <textarea id="messages" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.add.hint} />
          <div className="line">
            <button className="main" disabled={!text.trim()}>
              {t.add.read}
            </button>
            {book.sample && !text && (
              <button type="button" className="plain" onClick={() => setText(SAMPLE_MESSAGES(now))}>
                {t.add.sample}
              </button>
            )}
          </div>
          <p className="small">{t.add.stays}</p>
        </form>
      )}
    </section>
  )
}

function Bills() {
  const { book, now, lang, t, addBill, dropBill } = useBook()
  const [open, setOpen] = useState(false)
  const due = safeToSpend(book, now).due.filter((b) => b.day <= now + LISTED)
  const repeat = findRepeats(book)[0]
  return (
    <section>
      <h2>{t.bills.title}</h2>
      {due.length ? (
        <ul className="rows">
          {due.map((b) => (
            <li key={b.name + b.day}>
              <span className="what">
                {b.name} <small>{showDay(b.day, lang)}</small>
              </span>
              <span className="amount">{rupees(b.amount)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p>{t.bills.none}</p>
      )}
      {repeat && (
        <p className="found">
          {t.bills.found(repeat.name, rupees(repeat.amount))} <button onClick={() => addBill(repeat)}>{t.bills.keep}</button>
        </p>
      )}
      {book.bills.length > 0 && (
        <details>
          <summary>{t.bills.all}</summary>
          <ul className="rows">
            {book.bills.map((b) => (
              <li key={b.id}>
                <span className="what">
                  {b.name} <small>{b.day}</small>
                </span>
                <span className="amount">{rupees(b.amount)}</span>
                <button className="x" aria-label={t.bills.remove(b.name)} onClick={() => dropBill(b.id)}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
      {open ? (
        <form
          className="bill"
          onSubmit={(e) => {
            e.preventDefault()
            const data = new FormData(e.currentTarget)
            addBill({ name: String(data.get("name")).trim(), amount: Number(data.get("amount")), day: Number(data.get("day")) })
            setOpen(false)
          }}
        >
          <label>
            {t.bills.name}
            <input name="name" required maxLength={40} autoFocus />
          </label>
          <label>
            {t.bills.amount}
            <input name="amount" type="number" inputMode="decimal" min="1" step="any" required />
          </label>
          <label>
            {t.bills.day}
            <input name="day" type="number" inputMode="numeric" min="1" max="31" required />
          </label>
          <div className="line">
            <button className="main">{t.safe.save}</button>
            <button type="button" className="plain" onClick={() => setOpen(false)}>
              {t.add.cancel}
            </button>
          </div>
        </form>
      ) : (
        <button className="plain" onClick={() => setOpen(true)}>
          {t.bills.add}
        </button>
      )}
    </section>
  )
}

function Weeks() {
  const { book, now, lang, t } = useBook()
  const weeks = fullWeeks(book.entries, now).slice(-12)
  if (weeks.length < WEEKS_NEEDED) return null
  const slow = quantile(weeks.map((w) => w.income), 0.25)
  const top = Math.max(...weeks.map((w) => w.income), 1)
  return (
    <section>
      <h2>{t.weeks.title}</h2>
      <p>{t.weeks.text(rupees(slow))}</p>
      <div className="weeks">
        <ol>
          {weeks.map((w) => (
            <li key={w.start} data-slow={w.income < slow}>
              <span className="money">
                <span>{rupees(w.income)}</span>
              </span>
              <i style={{ height: `calc((100% - 3.4rem) * ${w.income / top})` }} />
              <span className="date">{showDay(w.start, lang)}</span>
            </li>
          ))}
        </ol>
        <i className="slow" style={{ bottom: `calc(1.7rem + (100% - 3.4rem) * ${slow / top})` }} />
      </div>
    </section>
  )
}

function Payments() {
  const { book, lang, t, drop } = useBook()
  const [all, setAll] = useState(false)
  const shown = all ? book.entries : book.entries.slice(0, 8)
  return (
    <section>
      <h2>{t.list.title}</h2>
      {!shown.length && <p>{t.list.empty}</p>}
      <ul className="rows">
        {shown.map((e) => (
          <li key={e.id}>
            <span className="what">
              {e.what}{" "}
              <small>
                {showDay(toDay(e.date), lang)}, {t.kinds[e.kind]}
              </small>
            </span>
            <span className={e.amount > 0 ? "amount in" : "amount"}>
              {e.amount > 0 ? "+" : ""}
              {rupees(e.amount)}
            </span>
            <button className="x" aria-label={t.list.remove(e.what)} onClick={() => drop(e.id)}>
              ×
            </button>
          </li>
        ))}
      </ul>
      {!all && book.entries.length > shown.length && (
        <button className="plain" onClick={() => setAll(true)}>
          {t.list.all(book.entries.length)}
        </button>
      )}
    </section>
  )
}

function Ask() {
  const { book, now, lang, t } = useBook()
  const [live, setLive] = useState(false)
  const [text, setText] = useState("")
  const [asked, setAsked] = useState("")
  const [answer, setAnswer] = useState("")
  const [problem, setProblem] = useState("")
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    fetch("/api/ask").then((r) => r.json()).then((d) => setLive(d.live)).catch(() => {})
  }, [])
  if (!live) return null

  const ask = async (question: string) => {
    if (busy || !question.trim()) return
    setBusy(true)
    setAsked(question)
    setAnswer("")
    setProblem("")
    try {
      const reply = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, lang, facts: factsFor(book, now, question) }),
      })
      const data = await reply.json()
      if (reply.ok) setAnswer(data.answer)
      else setProblem(data.error)
      if (reply.ok) setText("")
    } catch {
      setProblem("The server did not answer.")
    }
    setBusy(false)
  }
  return (
    <section>
      <h2>{t.ask.title}</h2>
      <form
        className="line"
        onSubmit={(e) => {
          e.preventDefault()
          ask(text)
        }}
      >
        <input aria-label={t.ask.title} value={text} maxLength={MAX_QUESTION} onChange={(e) => setText(e.target.value)} placeholder={t.ask.hint} />
        <button className="main" disabled={busy || !text.trim()}>
          {t.ask.send}
        </button>
      </form>
      {!asked && (
        <ul className="ideas">
          {t.ask.ideas.map((q) => (
            <li key={q}>
              <button onClick={() => ask(q)}>{q}</button>
            </li>
          ))}
        </ul>
      )}
      <div aria-live="polite">
        {asked && <p className="asked">{asked}</p>}
        {busy && <p>{t.ask.wait}</p>}
        {answer && <p className="answer">{answer}</p>}
        {problem && <p className="problem">{problem}</p>}
      </div>
      <p className="small">{t.ask.note}</p>
    </section>
  )
}
