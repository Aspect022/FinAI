// The money maths. Everything here runs on the person's own device and has no side effects.

export type Kind = "work" | "food" | "fuel" | "home" | "rent" | "bills" | "repair" | "people" | "other"

/** Money in is positive, money out is negative. */
export interface Entry {
  id: string
  date: string // YYYY-MM-DD
  amount: number
  what: string
  kind: Kind
  /** The bank's reference number, so the same message is never counted twice. */
  ref?: string
}
export interface Bill {
  id: string
  name: string
  amount: number
  day: number // day of the month
}
export interface Book {
  /** Money before the first entry. Balance = opening + all entries. */
  opening: number
  entries: Entry[]
  bills: Bill[]
  sample?: boolean
}
export interface Week {
  start: number
  income: number
  /** Everyday spending, without rent and bills. */
  spent: number
}

const DAY = 86_400_000
export const toDay = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / DAY)
export const toDate = (day: number) => new Date(day * DAY).toISOString().slice(0, 10)
/** Monday of that week. */
export const weekStart = (day: number) => day - ((((day + 3) % 7) + 7) % 7)
export const today = () => {
  const d = new Date()
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY)
}

export const isFixed = (kind: Kind) => kind === "rent" || kind === "bills"
export const balanceOf = (book: Book) => book.entries.reduce((sum, e) => sum + e.amount, book.opening)

export function quantile(values: number[], q: number) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const at = (sorted.length - 1) * q
  const low = Math.floor(at)
  return sorted[low] + (sorted[Math.min(low + 1, sorted.length - 1)] - sorted[low]) * (at - low)
}

/** Every finished week since the first entry. Weeks without work count as zero. */
export function fullWeeks(entries: Entry[], now: number): Week[] {
  const past = entries.filter((e) => toDay(e.date) <= now)
  if (!past.length) return []
  const first = Math.min(...past.map((e) => toDay(e.date)))
  // A first week that started late would look like a slow week, so it is left out.
  const begin = first - weekStart(first) <= 1 ? weekStart(first) : weekStart(first) + 7
  const weeks: Week[] = []
  for (let start = begin; start + 7 <= weekStart(now); start += 7) weeks.push({ start, income: 0, spent: 0 })
  for (const e of past) {
    const week = weeks[(weekStart(toDay(e.date)) - begin) / 7]
    if (!week) continue
    if (e.amount > 0 && e.kind !== "people") week.income += e.amount
    else if (e.amount < 0 && !isFixed(e.kind)) week.spent -= e.amount
  }
  return weeks
}

/** The next date a bill falls on, from `from` on. A bill on the 31st moves to the last day of short months. */
function dueDays(bill: Bill, from: number, to: number) {
  const days: number[] = []
  const d = new Date(from * DAY)
  for (let m = 0; m <= Math.ceil((to - from) / 28) + 1; m++) {
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m + 1, 0)).getUTCDate()
    const due = Math.round(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + m, Math.min(bill.day, last)) / DAY)
    if (due >= from && due <= to) days.push(due)
  }
  return days
}

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => w.length > 2)

/** True if this bill was already paid in the ten days before it is due. */
function isPaid(bill: Bill, due: number, entries: Entry[]) {
  return entries.some((e) => {
    const day = toDay(e.date)
    const close = Math.abs(-e.amount - bill.amount) <= bill.amount * 0.1
    return e.amount < 0 && day <= due && day >= due - 10 && close && (isFixed(e.kind) || words(bill.name).some((w) => words(e.what).includes(w)))
  })
}

export interface Due {
  day: number
  name: string
  amount: number
}
export function billsDue(book: Book, from: number, to: number): Due[] {
  return book.bills
    .flatMap((b) => dueDays(b, from, to).filter((d) => !isPaid(b, d, book.entries)).map((day) => ({ day, name: b.name, amount: b.amount })))
    .sort((a, b) => a.day - b.day)
}

/** Twelve weeks, the same as the look ahead. A shorter view would call it safe to use up all savings. */
export const HORIZON = 84
/** How far ahead bills are listed. */
export const LISTED = 28
export const WEEKS_NEEDED = 3

/** Money plans look at the last twelve weeks. */
const RECENT = 12

function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Possible futures, drawn week by week at random from the person's own past.
 * Each holds the money at the end of every week if nothing but the bills is paid.
 */
function futures(book: Book, now: number, weeksAhead: number, runs: number): number[][] {
  const incomes = fullWeeks(book.entries, now).slice(-RECENT).map((w) => w.income)
  if (incomes.length < WEEKS_NEEDED) return []
  const next = random(7)
  const bills = Array.from({ length: weeksAhead }, (_, w) =>
    billsDue(book, now + (w ? w * 7 + 1 : 0), now + (w + 1) * 7).reduce((s, b) => s + b.amount, 0),
  )
  const balance = balanceOf(book)
  return Array.from({ length: runs }, () => {
    let money = balance
    return bills.map((bill) => (money += incomes[Math.floor(next() * incomes.length)] - bill))
  })
}

export interface Safe {
  /** What can be spent each day until `until`, with every bill paid on time. */
  perDay: number
  balance: number
  /** Income in a slow week: a quarter of the person's weeks were slower. */
  slowWeek: number
  weeks: number
  /** The bill that limits the amount, if one does. Without it, the futures do. */
  tight?: Due
  /** Missing money if even spending nothing is not enough. */
  short: number
  until: number
  due: Due[]
}

/**
 * The largest steady daily amount that passes two checks for the next twelve weeks:
 * 1. Every bill is covered on its day, even if all weeks are slow ones.
 * 2. The money lasts in nine of ten futures. This one catches several bad weeks in a row.
 */
export function safeToSpend(book: Book, now: number, horizon = HORIZON): Safe {
  const weeks = fullWeeks(book.entries, now).slice(-RECENT)
  const slowWeek = weeks.length >= WEEKS_NEEDED ? Math.round(quantile(weeks.map((w) => w.income), 0.25)) : 0
  const balance = balanceOf(book)
  const until = now + horizon
  const due = billsDue(book, now, until)
  let perDay = (balance + (slowWeek / 7) * horizon - due.reduce((s, b) => s + b.amount, 0)) / horizon
  let short = Math.max(0, -perDay * horizon)
  let tight: Due | undefined
  let paid = 0
  for (const bill of due) {
    paid += bill.amount
    const days = Math.max(bill.day - now, 1)
    const left = balance + (slowWeek / 7) * (bill.day - now) - paid
    short = Math.max(short, -left)
    if (left / days < perDay) {
      perDay = left / days
      tight = bill
    }
  }
  const most = futures(book, now, Math.round(horizon / 7), 1000).map((money) => Math.min(...money.map((m, w) => m / (7 * (w + 1)))))
  const lasting = most.length ? quantile(most, 0.1) : Infinity
  if (lasting < perDay) {
    perDay = lasting
    tight = undefined
  }
  return { perDay: Math.max(0, Math.floor(perDay)), balance, slowWeek, weeks: weeks.length, tight, short: Math.ceil(short), until, due }
}

/** What the person usually spends in a day, without rent and bills. */
export const usualPerDay = (weeks: Week[]) => Math.round(quantile(weeks.map((w) => w.spent), 0.5) / 7)

export interface Ahead {
  /** Balance at the end of each week: a bad, a middle and a good future. */
  bad: number[]
  middle: number[]
  good: number[]
  runs: number
  /** Futures in which the money never ran out. */
  fine: number
  /** In the futures that failed, the week in which it usually happened. */
  troubleWeek?: number
}

/** What happens in a thousand futures when the same amount is spent every day. */
export function lookAhead(book: Book, now: number, perDay: number, weeksAhead = 12, runs = 1000): Ahead | undefined {
  const all = futures(book, now, weeksAhead, runs).map((money) => money.map((m, w) => m - perDay * 7 * (w + 1)))
  if (!all.length) return
  const trouble = all.map((money) => money.findIndex((m) => m < 0) + 1).filter(Boolean)
  const ends = Array.from({ length: weeksAhead }, (_, w) => all.map((money) => money[w]))
  const line = (q: number) => ends.map((e) => Math.round(quantile(e, q)))
  return {
    bad: line(0.1),
    middle: line(0.5),
    good: line(0.9),
    runs,
    fine: runs - trouble.length,
    troubleWeek: trouble.length ? Math.round(quantile(trouble, 0.5)) : undefined,
  }
}

/** Payments that come back every month at about the same amount and are not in the bill list yet. */
export function findRepeats(book: Book): Omit<Bill, "id">[] {
  const groups = new Map<string, Entry[]>()
  for (const e of book.entries) if (e.amount < 0) groups.set(e.what.toLowerCase(), [...(groups.get(e.what.toLowerCase()) ?? []), e])
  const found: Omit<Bill, "id">[] = []
  for (const list of groups.values()) {
    list.sort((a, b) => a.date.localeCompare(b.date))
    const months = new Set(list.map((e) => e.date.slice(0, 7)))
    const last = list[list.length - 1]
    const same = list.every((e) => Math.abs(e.amount - last.amount) <= Math.abs(last.amount) * 0.1)
    const days = list.map((e) => Number(e.date.slice(8)))
    if (months.size < 2 || list.length !== months.size || !same || Math.max(...days) - Math.min(...days) > 4) continue
    const known = book.bills.some((b) => words(b.name).some((w) => words(last.what).includes(w)) || b.name.toLowerCase() === last.what.toLowerCase())
    if (!known) found.push({ name: last.what, amount: Math.abs(last.amount), day: Number(last.date.slice(8)) })
  }
  return found
}
