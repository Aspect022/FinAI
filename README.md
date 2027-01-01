# FinAI

Money planning for people whose pay changes every week, such as delivery riders and day workers. In English and Hindi.

[![Watch the demo](Docs/cover.webp)](https://github.com/Aspect022/FinAI/releases/tag/demo-video)

**Try it: [moneyfyi.vercel.app](https://moneyfyi.vercel.app)** (there is a sample, so you do not have to type anything)

Most budget apps expect one salary on the same day every month. FinAI starts from weeks that go up and down, and answers one question first: how much can I spend today and still pay every bill?

## What it does

- **Reads your bank messages.** Paste SMS alerts from your bank or UPI app, or write notes such as `petrol 300` or `zomato 1250 mila`. You check the result before it is added. One-time passwords, adverts and failed payments are left out, and a bank message with a reference number is never counted twice.
- **Works out a safe daily amount** for the next 12 weeks, with each bill paid on its day.
- **Shows what could happen.** Move a slider to change your daily spending and see in how many of 1,000 possible futures your money lasts.
- **Shows what small monthly savings would have become** in real Indian funds, including the worst time to start. It uses real past prices and does not tell you what to buy.
- **Answers questions** such as "Can I buy a helmet for 1200?". This part uses AI and needs a key. Everything else works without one.

## How the safe amount is worked out

It is the largest daily amount that passes two checks:

1. Every bill is covered on its day, even if all of the next weeks are slow. A slow week is one that only a quarter of your last 12 weeks fell below.
2. Your money lasts in 9 of 10 futures. Each future is 12 weeks picked at random from your own past weeks, so several bad weeks in a row can happen.

The code is in [`Frontend/lib/plan.ts`](Frontend/lib/plan.ts), and the tests check it against amounts worked out by hand.

## Where your data goes

- Payments and bills stay in your browser. There is no account and no database.
- Messages are read on your device by ordinary code, not by AI.
- A question sends your totals, your bills and their names to the AI service. It does not send your list of payments.
- The AI does no maths. The app works out every amount first, and an answer with an amount that is not in your numbers is rejected.

## Limits

- It needs three full weeks of payments before it counts on future income.
- Bank messages differ. Common Indian formats are tested, but yours may be read wrongly, which is why you check them first.
- The futures repeat your past. They do not know about festivals, illness or a new job.
- Fund prices come from [mfapi.in](https://www.mfapi.in/), a free service that is sometimes slow.

## Run it

Needs Node 22.6 or newer.

```bash
cd Frontend
npm install
npm run dev     # http://localhost:3000
npm test
```

For questions, add a key in `Frontend/.env.local`:

| Name | Use |
| --- | --- |
| `GEMINI_API_KEY` | A Gemini key. The free tier is enough. |
| `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` | Instead of Gemini, any service with the OpenAI chat format |

## Files

| Path | What is in it |
| --- | --- |
| `Frontend/lib/messages.ts` | Reads bank messages and notes |
| `Frontend/lib/plan.ts` | The safe amount and the futures |
| `Frontend/lib/funds.ts` | Monthly savings with past prices |
| `Frontend/lib/ask.ts` | What the AI is told, and the check on its answer |
| `Frontend/lib/words.ts` | Every text, in English and Hindi |

The first version was a team's hackathon prototype with sample data. It is in the [`hackathon-version`](https://github.com/Aspect022/FinAI/tree/hackathon-version) branch, and its slides are in `Docs`.

## License

[MIT](LICENSE)
