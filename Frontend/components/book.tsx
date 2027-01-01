"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { balanceOf, today, type Bill, type Book, type Entry } from "@/lib/plan.ts"
import { sampleBook } from "@/lib/sample.ts"
import { WORDS, type Lang } from "@/lib/words.ts"

interface Value {
  book: Book
  now: number
  lang: Lang
  t: (typeof WORDS)["en"]
  add: (entries: Omit<Entry, "id">[]) => void
  drop: (id: string) => void
  setMoneyNow: (amount: number) => void
  addBill: (bill: Omit<Bill, "id">) => void
  dropBill: (id: string) => void
}
const Context = createContext<Value | null>(null)
export const useBook = () => useContext(Context)!

const STORE = "finai-book"
const newId = () => Math.random().toString(36).slice(2, 10)

function load(): Book | undefined {
  try {
    const book = JSON.parse(localStorage.getItem(STORE) ?? "null")
    if (typeof book?.opening === "number" && Array.isArray(book.entries) && Array.isArray(book.bills)) return book
  } catch {}
}

export function App({ children }: { children: ReactNode }) {
  const [book, setBook] = useState<Book>()
  const [lang, setLang] = useState<Lang>("en")
  const [now, setNow] = useState(0)
  const path = usePathname()

  useEffect(() => {
    setNow(today())
    setBook(load())
    const saved = localStorage.getItem("finai-lang")
    const wanted = saved ?? (navigator.language.startsWith("hi") ? "hi" : "en")
    setLang(wanted === "hi" ? "hi" : "en")
    // The page can stay open past midnight on a phone.
    const wake = () => setNow(today())
    document.addEventListener("visibilitychange", wake)
    return () => document.removeEventListener("visibilitychange", wake)
  }, [])
  useEffect(() => void (document.documentElement.lang = lang), [lang])

  const t = WORDS[lang]
  const value = useMemo<Value | null>(() => {
    if (!book) return null
    const change = (next: Book) => {
      setBook(next)
      try {
        localStorage.setItem(STORE, JSON.stringify(next))
      } catch {}
    }
    return {
      book,
      now,
      lang,
      t,
      add: (entries) =>
        change({ ...book, entries: [...entries.map((e) => ({ ...e, id: newId() })), ...book.entries].sort((a, b) => b.date.localeCompare(a.date)) }),
      drop: (id) => change({ ...book, entries: book.entries.filter((e) => e.id !== id) }),
      setMoneyNow: (amount) => change({ ...book, opening: book.opening + amount - balanceOf(book) }),
      addBill: (bill) => change({ ...book, bills: [...book.bills, { ...bill, id: newId() }] }),
      dropBill: (id) => change({ ...book, bills: book.bills.filter((b) => b.id !== id) }),
    }
  }, [book, now, lang, t])

  const begin = (next: Book | undefined) => {
    setBook(next)
    try {
      if (next) localStorage.setItem(STORE, JSON.stringify(next))
      else localStorage.removeItem(STORE)
    } catch {}
    scrollTo({ top: 0 })
  }

  const links = [
    ["/", t.nav.today],
    ["/ahead", t.nav.ahead],
    ["/saving", t.nav.saving],
  ]
  return (
    <>
      <header>
        <Link className="name" href="/">
          FinAI
        </Link>
        <nav>
          {links.map(([to, name]) => (
            <Link key={to} href={to} aria-current={path === to ? "page" : undefined}>
              {name}
            </Link>
          ))}
        </nav>
        <button
          className="lang"
          lang={lang === "en" ? "hi" : "en"}
          onClick={() => {
            const next = lang === "en" ? "hi" : "en"
            setLang(next)
            localStorage.setItem("finai-lang", next)
          }}
        >
          {t.other}
        </button>
      </header>
      {!now ? (
        <main aria-busy="true" />
      ) : path === "/saving" || value ? (
        <Context.Provider value={value ?? ({ lang, t, now } as Value)}>
          {value?.book.sample && path !== "/saving" && (
            <p className="sample">
              {t.sampleBar} <button onClick={() => begin(undefined)}>{t.clear}</button>
            </p>
          )}
          {children}
          {value && (
            <footer>
              <p>{t.foot}</p>
              <button onClick={() => confirm(t.sure) && begin(undefined)}>{t.erase}</button>
            </footer>
          )}
        </Context.Provider>
      ) : (
        <Start t={t} begin={begin} now={now} />
      )}
    </>
  )
}

function Start({ t, begin, now }: { t: Value["t"]; begin: (book: Book) => void; now: number }) {
  const [mine, setMine] = useState(false)
  const [money, setMoney] = useState("")
  return (
    <main>
      <section className="panel start">
        <h1>{t.start.title}</h1>
        <p>{t.start.text}</p>
        {mine ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              begin({ opening: Number(money) || 0, entries: [], bills: [] })
            }}
          >
            <label htmlFor="money">{t.start.how}</label>
            <div className="line">
              <span className="rupee">
                <input id="money" type="number" inputMode="decimal" step="any" autoFocus required value={money} onChange={(e) => setMoney(e.target.value)} />
              </span>
              <button className="main">{t.start.go}</button>
            </div>
          </form>
        ) : (
          <div className="line">
            <button className="main" onClick={() => begin(sampleBook(now))}>
              {t.start.sample}
            </button>
            <button className="plain" onClick={() => setMine(true)}>
              {t.start.mine}
            </button>
          </div>
        )}
      </section>
    </main>
  )
}
