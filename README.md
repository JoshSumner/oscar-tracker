# Oscar Tracker

A phone-first site for a small group of friends trying to watch every Oscar-nominated film before the ceremony. It shows the countdown, hours watched and left, who has seen what, and which films are safe to discuss. Ratings stay hidden from everyone else until the ceremony starts.

## Try it

```sh
npm install
npm run setup   # creates the local database
npm run demo    # pretends it is February 20, 2026, before the ceremony
npm run dev     # uses today's date
```

Open http://localhost:8787. To use it from a phone on the same Wi-Fi, run `npm run demo -- --ip 0.0.0.0` and open your computer's address on port 8787. Run the tests with `npm test`.

## Where things live

| What | Where |
| --- | --- |
| Nominees, lengths, winners | `public/data/<year>.json`, generated from Wikipedia |
| Hand corrections, extra films, where to watch | `data/manual/<year>.json` |
| Ceremony dates and category points | `public/data/seasons.json`, `public/data/categories.json` |
| People, check-offs, ratings, pictures | Cloudflare D1 database, never in this repo |

`src/worker.js` is the only code that touches the database.

## Each year

1. Add the ceremony to `public/data/seasons.json`.
2. After nominations, run `npm run import -- 2027`. It writes nothing if any category has fewer than five nominees.
3. Add any lengths it reports missing to `data/manual/2027.json` and run it again.
4. After the ceremony, run it once more to pick up the winners.

## No passwords

People just pick a name, so anyone with the link can join or change check-offs. A rating is only sent back to the device that entered it until the ceremony starts.

## Putting changes online

Live at https://oscar-tracker.oscar-tracker.workers.dev. Sign in once with `npx wrangler login`, then:

```sh
npx wrangler d1 migrations apply oscar-tracker --remote   # only when migrations/ changed
npx wrangler deploy
```

Run these in a separate terminal from `npm run dev` or `npm run demo`, where each key is a shortcut.
