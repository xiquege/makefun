# Token Radar — make.fun bounty entry (token-radar-01)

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

## How the radar works

This section is the methodology: what the snapshot holds, how the value
model turns it into a ranking, how the board is chosen, what each farm
plan contains, and how to reproduce and check the whole build.

### The snapshot

The entry reads one sealed snapshot of 758 protocols, fetched from
DefiLlama's public protocol index on 2026-11-14. Each protocol carries
its slug, name, category, chains, TVL in whole dollars, seven-day TVL
change in per cent, market cap when it records a token, the day
DefiLlama began tracking it, and its token identifiers. A protocol is
treated as pre-token when it records no token: both its `gecko_id` and
its `symbol` are null. The snapshot names a watchlist of 40 protocols:
the ones at or above the $50,000,000 floor that record no token and are
not wrapped, staked or bridged products of a token that already trades.
The snapshot carries no ranking, no implied value and no farm plan;
deriving those is this entry's work.

### The value model (radar-2)

Every pre-token protocol gets one implied value in whole dollars:

    implied = round(TVL x 0.25 x growth x maturity x chains)

where the factors are:

- **growth** = 1 + clamp(change_7d, -80, 200) / 100 x 0.7. A protocol
  growing 10% in a week scores 1.07; one falling 10% scores 0.93. The
  clamp keeps a single wild week from deciding the ranking: no week
  counts as better than +200% or worse than -80%.
- **maturity** = 0.55 + 0.45 x sqrt(min(age_days, 1460) / 1460).
  `age_days` is the days from `listed_at` to the snapshot date
  (2026-11-14). A protocol tracked for four years scores 1.00; a
  newborn scores 0.55. The square root is deliberate: surviving the
  first year matters more than surviving the fourth. When `listed_at`
  is unreported, the age is taken as 365 days, giving 0.775.
- **chains** = 1 + 0.02 x min(chains - 1, 5). A protocol on six or more
  chains scores 1.10; a single-chain protocol scores 1.00.

The board shows each factor rounded to four decimals, but the implied
value itself is rounded only once, from the unrounded factors, so the
ranking never depends on display rounding. Nothing in the model looks
at a protocol's name: two protocols with the same figures get the same
value, and the model has no list of favourites. The largest possible
factor is 0.25 x 2.4 x 1.1, so no implied value ever reaches two thirds
of its protocol's TVL.

Worked example, the board's top row: Steakhouse Financial records
$2,753,981,495 of TVL, a seven-day change of -2.1935%, an age of 543
days and 11 chains. Growth is 0.9846, maturity 0.8244, chains 1.10,
and the implied value is $614,792,936.

### Board coverage: 226 rows

The board holds 226 rows: the 40 watchlist protocols plus 186 early
ones. An early row is a pre-token protocol below the $50M floor that
is not a centralised exchange and whose name does not end in a version
marker such as V2 or V3. Centralised exchanges are left out because
their TVL is customer balances on a venue, not a protocol to farm;
version-suffixed names are left out because they are usually a
re-deployment of a protocol the board already covers elsewhere. The
186 early rows are the whole set that passes those tests, not a
hand-picked top slice: every qualifying protocol below the floor is
on the board. Rows are ranked by implied value, rank 1 first, and the
implied values never rise as rank ascends.

The dashboard data also carries a live list of 24 protocols that do
record a token, the largest by market cap outside centralised
exchanges, so a reader can see what an already-issued token is worth
next to the pre-token board. Live protocols are never ranked on the
board itself: the board is only for tokens that do not exist yet.

### Farm plans

Every row carries an eight-step farm plan. The steps follow one of
eleven playbooks chosen by the protocol's category: vaults for risk
curators and capital allocators, lending for lenders, liquidity pools
for exchanges and yield, staking for stakers, bridges for bridges,
stablecoin steps for stable assets, and dedicated plans for
derivatives, insurance, prediction markets, real-world assets and the
generic deposit case. Each step states what to do, what it costs and
how long it takes; the plan opens with a fresh-wallet step, works
through weekly activity, a hold period and a risk trigger, and closes
with claiming only from the protocol's own page and unwinding in two
steps.

Two numbers in each plan come from the snapshot, not from a template:

- **Capital tier.** The opening deposit is $50, $100, $150 or $250
  depending on TVL: $50 below $100M, $100 from $100M, $150 from $1B,
  $250 for the largest. The follow-up amounts in the plan are half
  the opening deposit.
- **Hold length.** The plan asks for a 30, 45 or 60 day hold
  depending on age: 30 days for a protocol tracked a year or more
  (or of unknown age), 45 days for 180 to 359 days, 60 days for
  under 180 days. Younger protocols get the longer hold because a
  single snapshot says less about them.

### The dashboard

`dashboard/` is a static page with no network: it reads `data.js`
(the board, the live list and the model constants) and renders a
sortable, filterable board, a detail view for each protocol with its
model factors and farm plan, and a category filter. The three
screenshots in `screenshots/` show the board, a detail view and a
filtered view of that page at 1440x900.

### How to run

Node 22 or later, standard library only, nothing to install:

    MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts --input path/to/snapshot.json

The program reads the snapshot, writes `board.json` (the ranked
rows), `data.js` (the dashboard payload), copies `dashboard/` and
`screenshots/` into the output directory, and writes `dossier.json`
from them with the board library's `buildDossier`. The input defaults
to `/input/snapshot.json` and the output directory to `/output` when
neither is given. The program validates the snapshot, the board and
the written files before it reports success (see `lib/validate.ts`).

### Verification

Before the entry is trusted, these checks are run against a fresh
build in a clean directory:

1. Run the program twice into two different directories and compare
   them file for file: the outputs must be byte-identical.
2. `board.json` holds 226 rows, ranks exactly 1 to 226, implied
   values never rise with rank, all 40 watchlist slugs are covered,
   and every farm plan holds 8 steps of 20 to 600 characters.
3. The dashboard's own value and farm functions reproduce
   `board.json` for all 226 rows: no mismatches.
4. `dossier.json` is byte for byte what `buildDossier` writes from
   the output's `dashboard/` and `screenshots/`.
5. The three screenshots are whole PNGs, 1440x900, each under the
   512 KiB cap.

### Limits of the radar

An implied value is the entry's own claim about what a token would be
worth if the protocol's record stayed as it is. It does not predict
whether or when a token is issued, and "records no token" means the
snapshot carries none, never that the protocol has none. A farm plan
is a set of steps with costs and times, not a promise of a reward, and
farming can lose money: never farm with funds you cannot afford to
lose, and never pay a fee to claim anything.
