import test from "node:test"
import assert from "node:assert/strict"
import { balanceOf, billsDue, findRepeats, fullWeeks, lookAhead, quantile, safeToSpend, toDate, toDay, weekStart } from "./plan.ts"
import { isKnown, readMessages, worthChecking } from "./messages.ts"
import { everyPeriod, monthly, saveMonthly } from "./funds.ts"
import { factsFor, unknownAmounts } from "./ask.ts"
import { sampleBook, SAMPLE_MESSAGES } from "./sample.ts"

const NOW = toDay("2027-01-15") // a Friday
const read = (text) => readMessages(text, NOW).map((r) => r.entry ?? r.skipped)
const entry = (date, amount, what = "x", kind = "other") => ({ id: date + what, date, amount, what, kind })

test("bank messages: amount, side, shop, date and reference", () => {
  const cases = [
    ["Sent Rs.120.00 From HDFC Bank A/C x1234 To RAMU TEA STALL On 14/01/27 Ref 701412345678 Not You? Call 18002586161", [-120, "Ramu Tea Stall", "food", "2027-01-14", "701412345678"]],
    ["ICICI Bank Acct XX123 debited for Rs 250.00 on 12-Jan-27; SWIGGY credited. UPI:701298765432. Call 18002662", [-250, "Swiggy", "food", "2027-01-12", "701298765432"]],
    ["Rs.3,450.50 credited to a/c XX9876 on 11-01-27 by ZOMATO LTD (UPI Ref No 701187654321). Avl Bal Rs.9,210.75 -SBI", [3450.5, "Zomato Ltd", "work", "2027-01-11", "701187654321"]],
    ["INR 600.00 debited from A/c no. XX4321 on 10-01-27 at INDIAN OIL PUMP. Avl Bal INR 2,100.00", [-600, "Indian Oil Pump", "fuel", "2027-01-10", undefined]],
  ]
  for (const [text, [amount, what, kind, date, ref]] of cases) assert.deepEqual(read(text), [{ amount, what, kind, date, ref }], text)
})
test("messages that are not payments are left out", () => {
  for (const text of [
    "123456 is your OTP for a payment of Rs.500 at AMAZON. Do not share. -HDFC Bank",
    "Rs.999 will be debited from your A/c XX12 on 20-01-27 for NETFLIX.",
    "UPI payment of Rs.200 to RAVI failed. No money was taken from your bank account.",
    "You have a pre-approved loan of Rs.50,000 from XYZ Bank. Apply now!",
  ])
    assert.deepEqual(read(text), ["not-a-payment"], text)
})
test("the balance is never taken for the amount", () => {
  assert.equal(read("A/c XX11: Avl Bal Rs 8,000.00. Rs 75 debited to CHAI POINT on 15-01-27")[0].amount, -75)
})
test("short notes in English and Hindi", () => {
  const pick = (t) => read(t).map((e) => [e.amount, e.what, e.kind])
  assert.deepEqual(pick("petrol 300\nzomato 1,250\nkiraya 4500 diya"), [[-300, "Petrol", "fuel"], [1250, "Zomato", "work"], [-4500, "Kiraya diya", "rent"]])
  assert.deepEqual(pick("पेट्रोल 200"), [[-200, "पेट्रोल", "fuel"]])
  assert.deepEqual(pick("chai -20\n+500 bhai"), [[-20, "Chai", "food"], [500, "Bhai", "people"]])
  assert.equal(read("yesterday lunch 90")[0].date, "2027-01-14")
  assert.equal(read("28 dec petrol 250")[0].date, "2026-12-28")
  assert.deepEqual(read("hello there"), ["no-amount"])
})
test("a payment is added once, and unclear names are marked", () => {
  const [e] = read("Rs.90 debited from A/c X1 to CHAI POINT on 14-01-27 Ref 701412345678")
  assert.ok(isKnown(e, [{ ...e, id: "1" }]))
  assert.ok(!isKnown({ ...e, ref: "701412349999" }, [{ ...e, id: "1" }]))
  const [note] = readMessages("zomato 300", NOW)
  assert.ok(worthChecking(note) && !worthChecking(readMessages("zomato se 300 mila", NOW)[0]))
})
test("weeks start on Monday, and a week without work counts", () => {
  assert.equal(toDate(weekStart(NOW)), "2027-01-11")
  const weeks = fullWeeks([entry("2026-12-21", 1000, "a", "work"), entry("2027-01-05", 500, "b", "work"), entry("2027-01-12", 900, "c", "work")], NOW)
  assert.deepEqual(weeks.map((w) => w.income), [1000, 0, 500])
})
test("safe to spend keeps enough for a bill, worked by hand", () => {
  // No income history: 3,000 now, rent of 2,000 in 5 days. 1,000 is left for 28 days.
  const book = { opening: 3000, entries: [], bills: [{ id: "r", name: "Rent", amount: 2000, day: 20 }] }
  assert.equal(safeToSpend(book, NOW, 28).perDay, Math.floor(1000 / 28))
  // Steady weeks of 1,400 add 200 a day. By the 20th: 1,500 + 5 * 200 - 2,000 = 500 over 5 days.
  const weeks = ["2026-12-14", "2026-12-21", "2026-12-28", "2027-01-04"].map((d) => entry(d, 1400, d, "work"))
  const safe = safeToSpend({ ...book, opening: 1500 - 5600, entries: weeks }, NOW, 28)
  assert.deepEqual([safe.slowWeek, safe.perDay, safe.tight.name, safe.short], [1400, 100, "Rent", 0])
  assert.equal(safeToSpend({ ...book, opening: 500 }, NOW, 28).short, 1500)
})
test("spending the safe amount never runs out in slow weeks", () => {
  const book = sampleBook(NOW)
  const safe = safeToSpend(book, NOW)
  for (let d = 1; d <= 84; d++) {
    const bills = safe.due.filter((b) => b.day <= NOW + d).reduce((s, b) => s + b.amount, 0)
    assert.ok(safe.balance + (safe.slowWeek / 7) * d - bills - safe.perDay * d >= -1, `day ${d}`)
  }
  assert.ok(safe.perDay > 0)
})
test("nine of ten futures hold at the safe amount", () => {
  const book = sampleBook(NOW)
  const { perDay } = safeToSpend(book, NOW)
  assert.ok(lookAhead(book, NOW, perDay).fine >= 899)
  assert.ok(lookAhead(book, NOW, perDay + 15).fine < 900)
})
test("a paid bill is not counted again, and the 31st fits every month", () => {
  const bills = [{ id: "r", name: "Rent", amount: 2000, day: 18 }]
  const paid = [entry("2027-01-14", -2000, "Rent", "rent")]
  assert.equal(billsDue({ opening: 0, entries: paid, bills }, NOW, NOW + 28).length, 0)
  const days = billsDue({ opening: 0, entries: [], bills: [{ ...bills[0], day: 31 }] }, NOW, NOW + 60).map((b) => toDate(b.day))
  assert.deepEqual(days, ["2027-01-31", "2027-02-28"])
})
test("futures: no spending is always fine, too much never is", () => {
  const book = sampleBook(NOW)
  assert.equal(lookAhead({ ...book, bills: [] }, NOW, 0).fine, 1000)
  const broke = lookAhead(book, NOW, 5000)
  assert.equal(broke.fine, 0)
  assert.equal(broke.troubleWeek, 1)
  assert.deepEqual(lookAhead(book, NOW, 400), lookAhead(book, NOW, 400))
  assert.equal(lookAhead({ opening: 10, entries: [], bills: [] }, NOW, 1), undefined)
})
test("finds a monthly payment that is not in the bill list", () => {
  const entries = [entry("2026-11-05", -4500, "Room rent", "rent"), entry("2026-12-05", -4500, "Room rent", "rent"), entry("2026-12-07", -50), entry("2026-12-20", -50)]
  assert.deepEqual(findRepeats({ opening: 0, entries, bills: [] }), [{ name: "Room rent", amount: 4500, day: 5 }])
  assert.equal(findRepeats({ opening: 0, entries, bills: [{ id: "1", name: "Rent", amount: 4500, day: 5 }] }).length, 0)
})
test("fund prices: first price of each month, and a plan worked by hand", () => {
  const prices = monthly([{ date: "04-02-2026", nav: "20" }, { date: "02-02-2026", nav: "20" }, { date: "01-01-2026", nav: "10" }, { date: "02-03-2026", nav: "15" }, { date: "01-04-2026", nav: "0" }])
  assert.deepEqual(prices.map((p) => p.price), [10, 20, 15])
  // 100 at 10 and 100 at 20 is 15 units, worth 15 each.
  assert.deepEqual([saveMonthly(prices, 0, 2, 100).putIn, saveMonthly(prices, 0, 2, 100).worth], [200, 225])
  const all = everyPeriod(prices, 1)
  assert.deepEqual([all.count, all.lost, Math.round(all.worst), Math.round(all.best)], [2, 1, 75, 200])
  assert.equal(everyPeriod(prices, 12), undefined)
})
test("the sample is complete and its messages can be read", () => {
  const book = sampleBook(NOW)
  assert.ok(fullWeeks(book.entries, NOW).length >= 10 && balanceOf(book) > 0)
  assert.ok(book.entries.every((e) => toDay(e.date) <= NOW))
  const lines = readMessages(SAMPLE_MESSAGES(NOW), NOW)
  assert.deepEqual([lines.filter((l) => l.entry).length, lines.filter((l) => l.skipped).length], [4, 1])
  assert.equal(quantile([1, 2, 3, 4], 0.5), 2.5)
})
test("the AI gets totals, a worked-out price, and no list of payments", () => {
  const book = sampleBook(NOW)
  const facts = factsFor(book, NOW, "Can I buy a helmet for 1,200?")
  assert.equal(facts.ifTheyBuyIt.moneyLeft, facts.moneyNow - 1200)
  assert.ok(facts.ifTheyBuyIt.safeToSpendPerDayAfter <= facts.safeToSpendPerDay)
  const sent = JSON.stringify(facts)
  for (const name of ["Zomato", "Kirana", "Petrol"]) assert.ok(!sent.includes(name), name)
  assert.ok(sent.length < 2000)
})
test("an amount the app never worked out is caught", () => {
  const facts = { moneyNow: 6240, safe: 210 }
  assert.deepEqual(unknownAmounts("You have ₹6,240. ₹1,200 is fine, ₹210 a day.", facts, "helmet for 1200"), [])
  assert.deepEqual(unknownAmounts("You will have ₹5,040 left.", facts, "helmet for 1200"), [5040])
})
