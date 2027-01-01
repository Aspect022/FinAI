// Reads bank messages and short notes such as "petrol 300". Runs on the device: nothing is sent anywhere.
import { toDate, toDay, type Entry, type Kind } from "./plan.ts"

export interface ReadLine {
  text: string
  entry?: Omit<Entry, "id">
  /** Why nothing was added. */
  skipped?: "not-a-payment" | "no-amount"
}

// The first match wins. Words in English, Hindi and Hindi written in English letters.
const KINDS: [Kind, RegExp][] = [
  ["rent", /\b(rent|kiraya|landlord|room)\b|किराया/i],
  ["bills", /\b(electricity|bijli|bescom|tneb|msedcl|recharge|jio|airtel|vi prepaid|bsnl|broadband|wifi|emi|loan|bajaj finance|insurance|lic|gas bill|water bill|school fees?|fees)\b|बिजली|रिचार्ज|किस्त|फीस/i],
  ["fuel", /\b(petrol|diesel|fuel|cng|pump|hpcl|bpcl|indian ?oil|iocl|shell|charging)\b|पेट्रोल|डीज़ल/i],
  ["repair", /\b(service|garage|puncture|tyre|tire|mechanic|repair|servicing|helmet)\b|पंचर|मरम्मत/i],
  ["work", /\b(zomato|swiggy|uber|ola|rapido|blinkit|zepto|porter|dunzo|urban ?company|amazon flex|flipkart|payout|salary|wages|tips?|incentive|kamai|kamaya|delivery|trips?)\b|कमाई|वेतन|मज़दूरी/i],
  ["home", /\b(grocer(y|ies)|kirana|sabzi|ration|milk|doodh|vegetables?|dmart|big ?basket|medical|pharmacy|medicines?|dawai|clothes|soap)\b|किराना|सब्ज़ी|सब्जी|दूध|राशन|दवा/i],
  ["food", /\b(food|lunch|dinner|breakfast|tea|chai|coffee|snacks?|khana|hotel|restaurant|dhaba|bakery|biryani|tiffin)\b|खाना|चाय|नाश्ता/i],
  ["people", /\b(mom|dad|mummy|papa|wife|brother|sister|friend|bhai|ghar bheja|sent home|home transfer)\b|घर भेज|मम्मी|पापा/i],
]
// Shops that a customer pays and a rider is paid by.
const BOTH_WAYS = /\b(zomato|swiggy|blinkit|zepto|uber|ola|rapido|dunzo|porter)\b/i

const OUT = /\b(debited|sent|paid|spent|withdrawn|purchase|deducted|diya|diye|kharch|gaya)\b|दिया|दिए|खर्च/i
const IN = /\b(credited|received|deposited|refund(ed)?|mila|mile|aaya|aaye|earned|kamaya)\b|मिला|मिले|आया|कमाया/i
const NOT_A_PAYMENT =
  /\b(otp|one[- ]time password|will be debited|declined|failed|unsuccessful|requested|has requested|pre-?approved|apply now|offer|due on|is due|reversed|minimum balance)\b/i
const BANK = /\b(a\/c|acct?|account|upi|vpa|bank|debited|credited|avl|imps|neft)\b/i
const AMOUNT = /(?:\brs\.?|\binr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i
const BALANCE = /\b(?:avl|avbl|available|bal|balance|clr)\b[^₹\d]{0,25}(?:rs\.?|inr|₹)?\s*[\d,]+(?:\.\d+)?/gi
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
const DATES = [
  /\b(20\d\d)-(\d{1,2})-(\d{1,2})\b/,
  /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/,
  /\b(\d{1,2})[- ]?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[- ,]*(\d{4}|\d{2})?\b/i,
]

function findDate(text: string, now: number): { date: string; rest: string } {
  for (const [i, pattern] of DATES.entries()) {
    const m = text.match(pattern)
    if (!m) continue
    const thisYear = Number(toDate(now).slice(0, 4))
    const year = i === 0 ? Number(m[1]) : m[3] ? Number(m[3].length === 2 ? `20${m[3]}` : m[3]) : thisYear
    const month = i === 2 ? MONTHS.indexOf(m[2].toLowerCase()) + 1 : Number(m[2])
    const day = Number(i === 0 ? m[3] : m[1])
    const rest = text.replace(m[0], " ")
    if (month < 1 || month > 12 || day < 1 || day > 31) continue
    let date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
    // "28 Dec" typed in January means last year.
    if (!m[3] && i === 2 && toDay(date) > now) date = `${year - 1}${date.slice(4)}`
    return { date: toDay(date) > now || Number.isNaN(toDay(date)) ? toDate(now) : date, rest }
  }
  if (/\b(yesterday)\b|कल/i.test(text)) return { date: toDate(now - 1), rest: text.replace(/\byesterday\b|कल/gi, " ") }
  return { date: toDate(now), rest: text.replace(/\btoday\b|\baaj\b|आज/gi, " ") }
}

const kindOf = (text: string): Kind => KINDS.find(([, words]) => words.test(text))?.[0] ?? "other"

const tidy = (name: string) => {
  const clean = name
    .replace(/@\S*/g, "")
    .replace(/[._*]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40)
  // Bank messages shout. "RAMU TEA STALL" reads better as "Ramu Tea Stall".
  return /[a-z]/.test(clean) ? clean.charAt(0).toUpperCase() + clean.slice(1) : clean.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase())
}

const END = String.raw`(?=\s+(?:on|ref|upi|via|using|avl|bal|at|dated|info|has|is|not)\b|[.,;()]|\s-|$)`
function otherSide(text: string, out: boolean): string {
  const patterns = out
    ? [/;\s*([^;.]{2,40}?)\s+credited\b/i, new RegExp(String.raw`\b(?:to|at|towards)\s+(?:vpa\s+)?(?!your\b|a\/c\b)([^\s].{1,40}?)${END}`, "i")]
    : [new RegExp(String.raw`\b(?:from|by)\s+(?:vpa\s+)?(?!your\b|a\/c\b)([^\s].{1,40}?)${END}`, "i")]
  for (const p of patterns) {
    const m = text.match(p)
    if (m && /\p{L}{2}/u.test(m[1]) && !/^(a\/c|acct|upi|imps|neft)/i.test(m[1])) return tidy(m[1])
  }
  return ""
}

function readBankMessage(text: string, now: number): ReadLine {
  if (NOT_A_PAYMENT.test(text)) return { text, skipped: "not-a-payment" }
  const withoutBalance = text.replace(BALANCE, " ")
  const amount = Number(withoutBalance.match(AMOUNT)?.[1]?.replace(/,/g, ""))
  const out = withoutBalance.search(OUT)
  const into = withoutBalance.search(IN)
  if (!amount) return { text, skipped: "no-amount" }
  if (out < 0 && into < 0) return { text, skipped: "not-a-payment" }
  // "Your account is debited ...; SHOP credited" is a payment: the first word decides.
  const isOut = into < 0 || (out >= 0 && out < into)
  const { date, rest } = findDate(withoutBalance, now)
  const what = otherSide(rest, isOut)
  const kind = kindOf(what || rest)
  return {
    text,
    entry: {
      date,
      amount: isOut ? -amount : amount,
      what: what || (isOut ? "Payment" : "Money in"),
      kind: kind === "work" && isOut ? (/zomato|swiggy/i.test(what) ? "food" : /blinkit|zepto/i.test(what) ? "home" : "other") : kind,
      ref: text.match(/\b(?:ref(?:erence)?(?:\s*(?:no|number))?|utr|rrn|upi(?:\s*ref)?)[\s:.#/-]*(?:no[\s:.]*)?(\d{9,})/i)?.[1],
    },
  }
}

function readNote(text: string, now: number): ReadLine {
  // Notes are short. A long text without a bank's words is an advert, a code or a chat.
  if (text.length > 60 || NOT_A_PAYMENT.test(text)) return { text, skipped: "not-a-payment" }
  const { date, rest } = findDate(text, now)
  const m = rest.match(/([+-])?\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*(?:\.\d{1,2})?)\s*(k\b)?/i)
  const amount = m ? Number(m[2].replace(/,/g, "")) * (m[3] ? 1000 : 1) : 0
  if (!m || !amount) return { text, skipped: "no-amount" }
  const name = rest.replace(m[0], " ")
  const kind = kindOf(name)
  const isIn = m[1] ? m[1] === "+" : IN.test(name) ? true : OUT.test(name) ? false : kind === "work"
  const what = tidy(name.replace(/^[\s:,.-]+|[\s:,.-]+$/g, "").replace(/\b(rs|inr|rupees|rupaye|for|on|from|to|se|ka|ki|ke|liye)\b/gi, " "))
  return { text, entry: { date, amount: isIn ? amount : -amount, what: what || (isIn ? "Money in" : "Payment"), kind } }
}

/** Pasted text becomes one result per message or note. */
export function readMessages(pasted: string, now: number): ReadLine[] {
  const results: ReadLine[] = []
  for (const block of pasted.replace(/\r/g, "").split(/\n\s*\n/)) {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean)
    if (!lines.length) continue
    // One bank message can run over several lines. A list of notes has an amount on every line.
    const payments = lines.filter((l) => AMOUNT.test(l.replace(BALANCE, " ")) || (!BANK.test(l) && /\d/.test(l))).length
    const parts = BANK.test(block) && payments <= 1 ? [lines.join(" ")] : lines
    for (const part of parts) results.push((BANK.test(part) ? readBankMessage : readNote)(part, now))
  }
  return results
}

/** True if this payment is already in the list. */
export const isKnown = (entry: Omit<Entry, "id">, entries: Entry[]) =>
  entries.some((e) =>
    entry.ref && e.ref ? entry.ref === e.ref : Boolean(entry.ref || e.ref) && e.date === entry.date && e.amount === entry.amount && e.what === entry.what,
  )

/** Names that can mean money in or out, so the person should look twice. */
export const worthChecking = (line: ReadLine) => !BANK.test(line.text) && BOTH_WAYS.test(line.text) && !IN.test(line.text) && !OUT.test(line.text)
