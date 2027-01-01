// What a fixed monthly amount would have become, from a fund's real past prices.

/** One price per month: the first one published in it. Oldest first. */
export interface MonthPrice {
  month: string // YYYY-MM
  price: number
}
export interface Saving {
  putIn: number
  /** Value at the end of each month, next to the total put in by then. */
  line: { month: string; putIn: number; worth: number }[]
  worth: number
}
export interface Periods {
  count: number
  /** Periods that ended with less money than was put in. */
  lost: number
  /** End value for every 100 put in. */
  worst: number
  middle: number
  best: number
  worstFrom: string
}

export function monthly(data: { date: string; nav: string }[]): MonthPrice[] {
  const first = new Map<string, { day: string; price: number }>()
  for (const { date, nav } of data) {
    const [day, month, year] = date.split("-")
    const price = Number(nav)
    if (!(price > 0) || !year) continue
    const key = `${year}-${month}`
    const have = first.get(key)
    if (!have || day < have.day) first.set(key, { day, price })
  }
  return [...first].map(([month, { price }]) => ({ month, price })).sort((a, b) => a.month.localeCompare(b.month))
}

/** Buys for the same amount every month from `start`, for `months` months, then looks at the value one month later. */
export function saveMonthly(prices: MonthPrice[], start: number, months: number, amount: number): Saving {
  let units = 0
  const line: Saving["line"] = []
  for (let i = 0; i < months; i++) {
    units += amount / prices[start + i].price
    line.push({ month: prices[start + i + 1].month, putIn: amount * (i + 1), worth: units * prices[start + i + 1].price })
  }
  return { putIn: amount * months, line, worth: line[line.length - 1].worth }
}

/** The same plan started in every month of the fund's history. */
export function everyPeriod(prices: MonthPrice[], months: number): Periods | undefined {
  const ends: { from: string; worth: number }[] = []
  for (let start = 0; start + months < prices.length; start++) {
    ends.push({ from: prices[start].month, worth: saveMonthly(prices, start, months, 100 / months).worth })
  }
  if (!ends.length) return
  ends.sort((a, b) => a.worth - b.worth)
  return {
    count: ends.length,
    lost: ends.filter((e) => e.worth < 100).length,
    worst: ends[0].worth,
    middle: ends[Math.floor(ends.length / 2)].worth,
    best: ends[ends.length - 1].worth,
    worstFrom: ends[0].from,
  }
}
