# Token Radar — make.fun bounty entry (token-radar-01)

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/xiquege/makefun/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/xiquege/makefun/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Build the best token launch radar. Prize pool $1,325 USDC (1st $1,000, 2nd–5th $50,
6th–10th $25). Entries close **2026-12-14 10:00 UTC**. Free entry.

## What this is

A Node 22 program (`main.ts`, repo root) that reads the kit snapshot
(`input/snapshot.json`, 758 DeFiLlama protocols as of 2026-11-14, floor $50M TVL),
ranks the pre-token protocols by an implied value, and writes a static dashboard
plus `board.json` and `dossier.json` into an output directory.

- **Board: 226 rows** — all 40 watchlist protocols, plus all 186 rankable
  pre-token protocols below the watchlist floor (that is the entire eligible
  early universe; there are no more). 24 live-token protocols are set aside
  with their market caps shown, not ranked as pre-token.
- **Value model "radar-2"** (`lib/model.ts`), derived only from snapshot fields —
  no hardcoded protocol names:
  `implied = round(TVL × 0.25 × (1 + clamp(change_7d, −80, 200)/100 × 0.7)
  × (0.55 + 0.45 × sqrt(min(age_days, 1460)/1460))
  × (1 + 0.02 × min(chains − 1, 5)))`
  TVL is the size of the claim, 7-day growth its direction, age (time since
  listing, unknown age = 365 days) its staying power with diminishing returns,
  chain count its spread. Top row: Steakhouse Financial, $614,792,936 implied.
- **Farm plans:** 8 concrete steps per row (fresh wallet, a category-specific
  primary action with a capital tier of $250/$150/$100/$50 by TVL, a secondary
  action, a weekly qualifying action, a hold of 30/45/60 days by age, a
  category-specific risk note with a trigger, claim only from the protocol's
  own link, a farm log and a two-step unwind). Every step states its cost and
  its time. All steps are generated from the protocol's own fields.
- **Dashboard** (`dashboard/`, dark navy + amber, no network, no external
  resources): sortable/filterable table, Watchlist / Early filter, chains
  column, Watchlist/Early badges, per-protocol detail view showing every
  multiplier and the full farm plan, and a model panel stating the formula.
  Dashboard source total 38,329 bytes (cap 65,536).
- **Screenshots** (`screenshots/`): 3 real browser captures of this dashboard —
  1-board, 2-detail, 3-filtered.

## How to run it

```sh
node --version   # needs Node 22.18+
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../token-radar-01-kit/input/snapshot.json
# writes out/board.json, out/data.js, out/dashboard/, out/screenshots/, out/dossier.json
```

The kit lives one level up in `../token-radar-01-kit/` (not part of this repo).

## Local checks passed (measured 2026-12-02)

- `main.ts` exits 0; board **226 rows**, all **40/40 watchlist slugs covered**,
  ranks exactly 1..226, implied values non-increasing, every farm plan 8 steps,
  every step 20–600 chars (max observed 234).
- **Determinism:** two runs into different output dirs are byte-identical
  (`diff -r` clean) — the grader runs the program twice.
- **Page/board agreement:** the dashboard's own `impliedOf` and `farmSteps`
  (extracted from `dashboard/app.js` and run in Node) reproduce `board.json`
  exactly for all 226 rows — 0 implied-value mismatches, 0 farm-plan mismatches.
- **Dossier:** `dossier.json` is byte-for-byte what `buildDossier('/output',
  {text_max_bytes: 65536})` writes (verified via `Buffer.compare`; note
  `buildDossier` returns a `Uint8Array`, not a string). Dossier text 38,593 bytes (cap 65,536); `board.json` 463,942 bytes (cap 8 MiB).
- Dashboard files contain no `http://` / `https://` references.

## Not yet run (needs repo + transcripts, which do not exist yet)

- `node cli/makefun.mjs check --kit . --repo <repo> --transcripts transcripts.tar.gz`
  from the kit — not run, because there is no GitHub repo and no transcript
  bundle yet. Do not claim it passed.
- There is **no local grade command for this competition** — the server grades
  every entry after submission.

## What is still needed to submit

1. Create the public GitHub repo **github.com/xiquege/token-radar-01**
   (owner `xiquege`), created after the competition opened (2026-11-14T10:00:00Z),
   with an OSI-approved license (LICENSE is included), and push this directory
   as the repo root. Do **not** include the kit or the snapshot in the repo.
2. Build a transcript bundle (`transcripts.tar.gz`) from the agent sessions
   that built this entry — the transcript gate requires ≥5 assistant turns,
   ≥30% of counted lines authored/pasted, and the entrypoint to have ≥1
   authored line.
3. Create a make.fun account, link the GitHub account `xiquege`, and submit
   the entry (title + entry message + signature) before **2026-12-14 10:00 UTC**.
4. Payout wallet for any prize (do NOT put this in the public repo):
   the Solana address supplied by the user — see the submission checklist
   outside this repo (`../SUBMIT_CHECKLIST.md`). Winners claim USDC to their
   own Solana wallet; first claim costs ~0.0025 SOL rent (deductible from prize).
5. Do not expect a guaranteed payout: prizes go to the top 10 by judged win
   rate; this entry is built to compete, not to guarantee $100.
