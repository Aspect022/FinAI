// A made-up delivery rider, so the app can be tried without typing anything.
import { toDate, weekStart, type Book, type Entry, type Kind } from "./plan.ts"

// Twelve weeks of income. Good weeks, two slow rainy ones, and one without work.
const WEEKS = [5200, 4700, 5900, 2600, 4400, 6100, 5300, 0, 4900, 3100, 5600, 4800]

export function sampleBook(now: number): Book {
  const entries: Entry[] = []
  const add = (day: number, amount: number, what: string, kind: Kind) =>
    day <= now && entries.push({ id: `s${entries.length}`, date: toDate(day), amount, what, kind })
  const monday = weekStart(now)
  const start = monday - WEEKS.length * 7
  WEEKS.forEach((income, w) => {
    const day = start + w * 7
    if (income) {
      add(day + 1, Math.round((income * 0.6) / 10) * 10, "Zomato payout", "work")
      add(day + 5, income - Math.round((income * 0.6) / 10) * 10, w % 3 ? "Swiggy payout" : "Zomato incentive", "work")
    }
    add(day, income ? -420 : -120, "Petrol", "fuel")
    add(day + 2, -(560 + ((w * 70) % 210)), "Kirana store", "home")
    add(day + 3, -(310 + ((w * 50) % 160)), "Lunch and chai", "food")
    add(day + 6, -(260 + ((w * 90) % 240)), "Weekend food", "food")
    if (w % 5 === 2) add(day + 4, -850, "Bike service", "repair")
  })
  add(monday, -420, "Petrol", "fuel")
  add(monday + 1, 2700, "Zomato payout", "work")
  add(monday + 2, -130, "Lunch and chai", "food")
  // Rent and recharge on fixed days of the month.
  for (let day = start; day <= now; day++) {
    const d = Number(toDate(day).slice(8))
    if (d === 5) add(day, -4500, "Room rent", "rent")
    if (d === 12) add(day, -299, "Jio recharge", "bills")
    if (d === 22) add(day, -2150, "Bike EMI", "bills")
  }
  entries.sort((a, b) => b.date.localeCompare(a.date))
  const sum = entries.reduce((s, e) => s + e.amount, 0)
  return {
    opening: 6240 - sum,
    entries,
    bills: [
      { id: "b1", name: "Room rent", amount: 4500, day: 5 },
      { id: "b2", name: "Bike EMI", amount: 2150, day: 22 },
      { id: "b3", name: "Jio recharge", amount: 299, day: 12 },
    ],
    sample: true,
  }
}

const short = (day: number) => {
  const [y, m, d] = toDate(day).split("-")
  return `${d}-${m}-${y.slice(2)}`
}
export const SAMPLE_MESSAGES = (now: number) => `Rs.1,840.00 credited to a/c XX9876 on ${short(now)} by SWIGGY PAYOUT (UPI Ref No 701587654321). Avl Bal Rs.8,080.00

Sent Rs.120.00 From HDFC Bank A/C x9876 To RAMU TEA STALL On ${short(now)} Ref 701512345678

INR 400.00 debited from A/c XX9876 on ${short(now - 1)} at INDIAN OIL PUMP. Avl Bal INR 6,240.00

482913 is your OTP for a payment of Rs.999 at FLIPKART. Do not share it with anyone.

puncture 80`
