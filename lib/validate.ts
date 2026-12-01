// lib/validate.ts — independent checks for the Token Radar build.
//
// This module knows the gate's shape but none of the model's internals:
// it reads the snapshot, the board and the dashboard payload as plain
// data and refuses anything that breaks the rules the scorer enforces,
// so a bad build fails here with a readable message instead of shipping
// a board the gate would reject. The entrypoint calls it twice — once
// on the structures in memory, once on the files as written — so the
// second pass catches write mistakes the first pass cannot see.
//
// Nothing here changes a value: every check either passes silently or
// throws, and the caller decides what a throw means (the entrypoint
// treats it as a failed run).

import * as fs from "node:fs";
import * as path from "node:path";

// --- Small shared helpers -------------------------------------------------

function fail(detail: string): never {
  throw new Error(`validation failed: ${detail}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isWhole(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

function isDateText(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}

function hasNoWhitespace(value: string): boolean {
  return value.length > 0 && !/\s/.test(value);
}

// --- The shapes being checked ---------------------------------------------

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface SnapshotData {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: string;
  age_days: number | null;
  implied_value_usd: number;
  model: Record<string, unknown>;
  farm_steps: string[];
}

export interface RadarPayload {
  as_of: string;
  source: string;
  floor_usd: number;
  model: Record<string, unknown>;
  model_version: string;
  watchlist: string[];
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  rows: Record<string, unknown>[];
  live: Record<string, unknown>[];
}

// The ten fields every protocol in the snapshot carries, no more and no
// fewer. A protocol with an extra or missing field is not the snapshot
// the gate describes, so the build stops rather than ranking it.
const PROTOCOL_FIELDS = [
  "slug",
  "name",
  "category",
  "chains",
  "tvl_usd",
  "change_7d",
  "mcap_usd",
  "listed_at",
  "gecko_id",
  "symbol",
] as const;

// --- Snapshot shape -------------------------------------------------------

// Check one protocol object against the snapshot's contract: exactly the
// ten fields, each of the right kind, with a slug no other protocol
// shares. Returns the slug so the caller can track the set.
function checkOneProtocol(value: unknown, seenSlugs: Set<string>): string {
  if (!isRecord(value)) fail("a protocol is not an object");
  const keys = Object.keys(value);
  if (keys.length !== PROTOCOL_FIELDS.length) {
    fail(`protocol has ${keys.length} fields, expected ${PROTOCOL_FIELDS.length}`);
  }
  for (const field of PROTOCOL_FIELDS) {
    if (!(field in value)) fail(`protocol is missing field ${field}`);
  }
  const p = value as unknown as SnapshotProtocol;
  if (typeof p.slug !== "string" || !hasNoWhitespace(p.slug)) {
    fail(`protocol has a bad slug: ${JSON.stringify(p.slug)}`);
  }
  if (seenSlugs.has(p.slug)) fail(`duplicate protocol slug ${p.slug}`);
  seenSlugs.add(p.slug);
  if (typeof p.name !== "string" || p.name.trim() === "") {
    fail(`protocol ${p.slug} has an empty name`);
  }
  if (p.category !== null && typeof p.category !== "string") {
    fail(`protocol ${p.slug} has a bad category`);
  }
  if (
    !Array.isArray(p.chains) ||
    p.chains.length === 0 ||
    p.chains.some((c) => typeof c !== "string" || c === "")
  ) {
    fail(`protocol ${p.slug} has a bad chains list`);
  }
  if (!isWhole(p.tvl_usd) || p.tvl_usd <= 0) {
    fail(`protocol ${p.slug} has a bad tvl_usd`);
  }
  if (p.change_7d !== null && typeof p.change_7d !== "number") {
    fail(`protocol ${p.slug} has a bad change_7d`);
  }
  // Market cap is a whole number of dollars when reported, null when the
  // protocol records no token, and -1 in a few rows where DefiLlama
  // carries no usable figure at all; all three are accepted as-is.
  if (p.mcap_usd !== null && !isWhole(p.mcap_usd)) {
    fail(`protocol ${p.slug} has a bad mcap_usd`);
  }
  if (p.listed_at !== null && !isDateText(p.listed_at)) {
    fail(`protocol ${p.slug} has a bad listed_at`);
  }
  if (
    (p.gecko_id !== null && typeof p.gecko_id !== "string") ||
    (p.symbol !== null && typeof p.symbol !== "string")
  ) {
    fail(`protocol ${p.slug} has a bad token id`);
  }
  return p.slug;
}

// Check the parsed snapshot as a whole: the fetch date, the floor, the
// protocol list and the watchlist naming only protocols that exist.
export function checkSnapshotShape(snapshot: unknown): asserts snapshot is SnapshotData {
  if (!isRecord(snapshot)) fail("snapshot is not an object");
  const s = snapshot as unknown as SnapshotData;
  if (!isDateText(s.as_of)) fail("snapshot as_of is not a date");
  if (typeof s.source !== "string" || s.source.trim() === "") {
    fail("snapshot source is empty");
  }
  if (typeof s.floor_usd !== "number" || s.floor_usd <= 0) {
    fail("snapshot floor_usd is not positive");
  }
  if (!Array.isArray(s.protocols) || s.protocols.length === 0) {
    fail("snapshot protocols is empty");
  }
  const seen = new Set<string>();
  for (const protocol of s.protocols) checkOneProtocol(protocol, seen);
  if (!Array.isArray(s.watchlist) || s.watchlist.length === 0) {
    fail("snapshot watchlist is empty");
  }
  const watchSeen = new Set<string>();
  for (const slug of s.watchlist) {
    if (typeof slug !== "string" || !seen.has(slug)) {
      fail(`watchlist names an unknown protocol: ${JSON.stringify(slug)}`);
    }
    if (watchSeen.has(slug)) fail(`watchlist repeats ${slug}`);
    watchSeen.add(slug);
  }
}

// --- Board rows -----------------------------------------------------------

// The capital tiers a farm plan may open with, and the hold lengths it
// may ask for. A plan naming another amount was not built by the
// model's tiers and is refused here.
const CAPITAL_TIERS = new Set([50, 100, 150, 250]);
const HOLD_DAYS = new Set([30, 45, 60]);

// Check one board row: identity, rank, value, token status, age and the
// farm plan's shape and size. The plan's first step names its capital
// tier and its hold step names its hold length; both must be ones the
// model actually uses.
function checkOneBoardRow(row: unknown, knownSlugs: Set<string>): void {
  if (!isRecord(row)) fail("a board row is not an object");
  const r = row as unknown as BoardRow;
  if (typeof r.slug !== "string" || !knownSlugs.has(r.slug)) {
    fail(`board row names an unknown slug: ${JSON.stringify(r.slug)}`);
  }
  if (typeof r.name !== "string" || r.name.trim() === "") {
    fail(`board row ${r.slug} has an empty name`);
  }
  if (!isWhole(r.rank) || r.rank < 1) {
    fail(`board row ${r.slug} has a bad rank`);
  }
  if (!isWhole(r.implied_value_usd) || r.implied_value_usd <= 0) {
    fail(`board row ${r.slug} has a bad implied value`);
  }
  // The model's largest possible factor is its base multiple (0.25)
  // times its capped growth (2.4) times its capped chain bonus (1.1),
  // so no honest implied value reaches two thirds of the protocol's TVL.
  if (r.implied_value_usd >= r.tvl_usd) {
    fail(`board row ${r.slug} implies more than its TVL`);
  }
  if (r.token_status !== "pre-token") {
    fail(`board row ${r.slug} is not a pre-token row`);
  }
  if (r.age_days !== null && (!isWhole(r.age_days) || r.age_days < 0)) {
    fail(`board row ${r.slug} has a bad age_days`);
  }
  if (!isRecord(r.model)) fail(`board row ${r.slug} has no model detail`);
  for (const key of ["growth_multiplier", "maturity_multiplier", "chain_multiplier"]) {
    const mult = r.model[key];
    if (typeof mult !== "number" || !Number.isFinite(mult) || mult <= 0) {
      fail(`board row ${r.slug} has a bad ${key}`);
    }
  }
  if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) {
    fail(`board row ${r.slug} has ${Array.isArray(r.farm_steps) ? r.farm_steps.length : "?"} farm steps`);
  }
  for (const step of r.farm_steps) {
    if (typeof step !== "string") fail(`board row ${r.slug} has a non-text farm step`);
    const trimmed = step.trim();
    if (trimmed.length < 20 || trimmed.length > 600) {
      fail(`board row ${r.slug} has a farm step of ${trimmed.length} characters`);
    }
  }
  const deposit = /\$(\d+)/.exec(r.farm_steps[1]);
  if (!deposit || !CAPITAL_TIERS.has(Number(deposit[1]))) {
    fail(`board row ${r.slug} opens with an unknown capital tier`);
  }
  const hold = /at least (\d+) days/.exec(r.farm_steps[4]);
  if (!hold || !HOLD_DAYS.has(Number(hold[1]))) {
    fail(`board row ${r.slug} asks for an unknown hold length`);
  }
}

// Check the board as a whole: enough rows, ranks exactly 1..N with no
// gaps or repeats, implied values that never rise as rank ascends, every
// watchlist slug covered, and no slug ranked twice.
export function checkBoardRows(board: unknown, snapshot: SnapshotData): void {
  if (!Array.isArray(board)) fail("board is not an array");
  if (board.length < 100 || board.length > 4000) {
    fail(`board has ${board.length} rows, outside 100..4000`);
  }
  const knownSlugs = new Set(snapshot.protocols.map((p) => p.slug));
  const ranked = new Set<number>();
  const covered = new Set<string>();
  let previousValue: number | null = null;
  for (const row of board) {
    checkOneBoardRow(row, knownSlugs);
    const r = row as BoardRow;
    if (ranked.has(r.rank)) fail(`rank ${r.rank} appears twice`);
    ranked.add(r.rank);
    if (covered.has(r.slug)) fail(`slug ${r.slug} appears twice`);
    covered.add(r.slug);
    if (previousValue !== null && r.implied_value_usd > previousValue) {
      fail(`implied value rises at rank ${r.rank}`);
    }
    previousValue = r.implied_value_usd;
  }
  for (let rank = 1; rank <= board.length; rank += 1) {
    if (!ranked.has(rank)) fail(`rank ${rank} is missing`);
  }
  for (const slug of snapshot.watchlist) {
    if (!covered.has(slug)) fail(`watchlist slug ${slug} is missing from the board`);
  }
  const values = board.map((row) => (row as BoardRow).implied_value_usd);
  if (new Set(values).size === 1) fail("board ranks nothing: all implied values are equal");
}

// --- Dashboard payload ----------------------------------------------------

// The radar-2 constants the payload must carry. They are the model's own
// numbers, so a payload with different ones was built by another model
// and does not match the board.
const EXPECTED_MODEL = {
  base_multiple: 0.25,
  growth_weight: 0.7,
  growth_floor: -80,
  growth_cap: 200,
  maturity_floor: 0.55,
  maturity_range: 0.45,
  maturity_days: 1460,
  unknown_age_days: 365,
  chain_step: 0.02,
  chain_max_bonus: 5,
} as const;

// Check the dashboard payload: it describes the same snapshot, carries
// the radar-2 model, its sizes add up, and its live list holds only
// protocols that record a token, ordered by market value.
export function checkRadarPayload(radar: unknown, snapshot: SnapshotData): void {
  if (!isRecord(radar)) fail("radar payload is not an object");
  const p = radar as unknown as RadarPayload;
  if (p.as_of !== snapshot.as_of) fail("radar payload as_of differs from the snapshot");
  if (p.source !== snapshot.source) fail("radar payload source differs from the snapshot");
  if (p.floor_usd !== snapshot.floor_usd) fail("radar payload floor differs from the snapshot");
  if (p.model_version !== "radar-2") fail("radar payload is not model radar-2");
  if (!isRecord(p.model)) fail("radar payload has no model constants");
  for (const [key, value] of Object.entries(EXPECTED_MODEL)) {
    if (p.model[key] !== value) fail(`radar model constant ${key} is ${String(p.model[key])}`);
  }
  if (
    !Array.isArray(p.watchlist) ||
    p.watchlist.length !== snapshot.watchlist.length ||
    p.watchlist.some((slug, i) => typeof slug !== "string" || !snapshot.watchlist.includes(slug as string) || p.watchlist.indexOf(slug) !== i)
  ) {
    fail("radar payload watchlist differs from the snapshot");
  }
  if (p.watchlist_size !== p.watchlist.length) fail("radar watchlist_size is wrong");
  if (!Array.isArray(p.rows) || p.board_size !== p.rows.length) {
    fail("radar board_size does not match its rows");
  }
  if (p.early_size !== p.board_size - p.watchlist_size) {
    fail("radar early_size does not add up");
  }
  if (!Array.isArray(p.live) || p.live_size !== p.live.length) {
    fail("radar live_size does not match its live list");
  }
  const bySlug = new Map(snapshot.protocols.map((proto) => [proto.slug, proto]));
  let previousMcap: number | null = null;
  for (const entry of p.live) {
    if (!isRecord(entry) || typeof entry.slug !== "string") {
      fail("radar live list has a bad entry");
    }
    const proto = bySlug.get(entry.slug as string);
    if (!proto) fail(`radar live list names an unknown slug: ${String(entry.slug)}`);
    if (proto.gecko_id === null && proto.symbol === null) {
      fail(`radar live list holds a pre-token protocol: ${proto.slug}`);
    }
    if (entry.mcap_usd !== proto.mcap_usd) {
      fail(`radar live entry ${proto.slug} has a wrong mcap_usd`);
    }
    const mcap = proto.mcap_usd ?? 0;
    if (previousMcap !== null && mcap > previousMcap) {
      fail("radar live list is not ordered by market value");
    }
    previousMcap = mcap;
  }
}

// --- Files as written ------------------------------------------------------

// The byte prefixes of the two image kinds the gate accepts.
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];

function startsWithBytes(bytes: Buffer, magic: number[]): boolean {
  return magic.every((byte, i) => bytes[i] === byte);
}

function checkImageFile(filePath: string): void {
  const bytes = fs.readFileSync(filePath);
  if (bytes.length > 512 * 1024) {
    fail(`${path.basename(filePath)} is over the 512 KiB screenshot cap`);
  }
  if (!startsWithBytes(bytes, PNG_MAGIC) && !startsWithBytes(bytes, JPEG_MAGIC)) {
    fail(`${path.basename(filePath)} is neither a whole PNG nor a JPEG`);
  }
}

// Re-read the written output directory and check what the gate will see:
// the board parses and holds the expected rows, the dashboard script
// carries the payload, the dashboard files are all present, the
// screenshots are whole images inside their size cap, and the dossier
// parses with the screenshots it claims.
export function checkWrittenOutputs(outputDir: string, expectedRows: number): void {
  const boardPath = path.join(outputDir, "board.json");
  const boardText = fs.readFileSync(boardPath, "utf8");
  let board: unknown;
  try {
    board = JSON.parse(boardText);
  } catch {
    fail("written board.json does not parse");
  }
  if (!isRecord(board) || !Array.isArray(board.rows)) {
    fail("written board.json has no rows array");
  }
  if (board.rows.length !== expectedRows) {
    fail(`written board.json has ${board.rows.length} rows, expected ${expectedRows}`);
  }
  if (Buffer.byteLength(boardText, "utf8") > 8 * 1024 * 1024) {
    fail("written board.json is over the 8 MiB cap");
  }

  const scriptText = fs.readFileSync(path.join(outputDir, "data.js"), "utf8");
  if (!scriptText.startsWith("window.RADAR=") || !scriptText.endsWith(";\n")) {
    fail("written data.js is not the dashboard payload script");
  }

  for (const name of ["index.html", "app.css", "app.js"]) {
    const file = path.join(outputDir, "dashboard", name);
    if (!fs.existsSync(file) || fs.statSync(file).size === 0) {
      fail(`written dashboard is missing ${name}`);
    }
  }

  const shotsDir = path.join(outputDir, "screenshots");
  const shots = fs
    .readdirSync(shotsDir)
    .filter((name) => !name.startsWith("."))
    .sort();
  if (shots.length < 3 || shots.length > 4) {
    fail(`written screenshots hold ${shots.length} images, expected 3 or 4`);
  }
  for (const name of shots) checkImageFile(path.join(shotsDir, name));

  const dossierText = fs.readFileSync(path.join(outputDir, "dossier.json"), "utf8");
  let dossier: unknown;
  try {
    dossier = JSON.parse(dossierText);
  } catch {
    fail("written dossier.json does not parse");
  }
  if (!isRecord(dossier) || !Array.isArray(dossier.images)) {
    fail("written dossier.json has no images list");
  }
  if (dossier.images.length !== shots.length) {
    fail("written dossier.json names a different number of screenshots than the directory holds");
  }
  for (const image of dossier.images as unknown[]) {
    if (!isRecord(image) || typeof image.base64 !== "string" || image.base64 === "") {
      fail("written dossier.json has an image without data");
    }
    const raw = Buffer.from(image.base64 as string, "base64");
    if (!startsWithBytes(raw, PNG_MAGIC) && !startsWithBytes(raw, JPEG_MAGIC)) {
      fail("written dossier.json embeds an image that is neither PNG nor JPEG");
    }
  }
  if (typeof dossier.text === "string" && Buffer.byteLength(dossier.text, "utf8") > 65536) {
    fail("written dossier text is over its 65,536 byte budget");
  }
}
