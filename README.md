# DompetKeluarga — Household Budget Site

[![make.fun bounty](https://make.fun/badge/best-household-budget-site-20261126-1457.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457)
[![rank](https://make.fun/badge/best-household-budget-site-20261126-1457/nelsenwiliam/makefun-household-budget-site/rank.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457)
[![reward](https://make.fun/badge/best-household-budget-site-20261126-1457/nelsenwiliam/makefun-household-budget-site/reward.svg)](https://make.fun/bounty/best-household-budget-site-20261126-1457)

A household budget site for the Wijaya family (November 2026) — an entry for the
[make.fun bounty “Make the best household budget site”](https://make.fun/bounty/best-household-budget-site-20261126-1457).
Referral code: `jec6kmxh`

## What it is

A static site (HTML/CSS/vanilla JS, no build step, no network requests) that runs in
a desktop browser and on a phone. Everything is stored in the browser's localStorage —
no account, no server, no data leaves the device.

- **Dashboard** — month summary (income Rp23.500.000, spending, what's left), a donut
  chart of spending by category, budgets running low, upcoming bills, savings goals,
  and the latest transactions.
- **Transactions** — full ledger with search, category filter, add and delete; totals
  update live.
- **Budgets** — envelope budgets per category with progress bars and editable amounts.
- **Bills** — recurring bills with due dates; mark paid with one click.
- **Goals** — savings goals with monthly contribution math and an add-funds form, plus
  a form to create new goals.
- **Reports** — 3-month income vs. spending chart and a 50/30/20 rule check.
- **Calculator** — an interactive 50/30/20 budget calculator with sliders that always
  sum to 100%.
- **About** — what the site does, the household members, and a data reset.

## Run it

Serve `app/` with any static server and open `index.html`, for example:

```sh
cd app && python3 -m http.server 8080
```

## Layout

- `main.ts` — the entry program: copies `app/` and `screenshots/` to `/output` and
  writes `/output/dossier.json` with the vendored make.fun library.
- `app/` — the site itself (`index.html`, `style.css`, `app.js`, `data.js`).
- `screenshots/` — real renders of the site in a browser (desktop + phone).
- `vendor/makefun-frontend.ts` — the kit's copy, unchanged.

## License

MIT
