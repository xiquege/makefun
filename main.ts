// Token Radar — entrypoint.
//
// The program turns one sealed DefiLlama snapshot into a ranked board of
// protocols that record no token yet, plus the dashboard data, the dossier
// and the static dashboard files the judge reads. It runs with Node's
// standard library only, reads nothing but the snapshot file, and writes
// nothing outside the output directory, so two runs over the same input
// produce byte-identical output.
//
// Pipeline, in order:
//   1. Read the snapshot text and parse it through the model library,
//      which rejects malformed input instead of guessing.
//   2. Build the ranked board and the dashboard payload from the parsed
//      snapshot (value model "radar-2", watchlist plus early protocols).
//   3. Check the snapshot, the board and the payload with the validator
//      in lib/validate.ts, so a broken build fails loudly here instead
//      of shipping a board the gate would refuse.
//   4. Write board.json and data.js, copy dashboard/ and screenshots/
//      into the output directory, then write dossier.json from them
//      with the board library's buildDossier.
//   5. Re-read the written files and check them once more from disk,
//      so what the gate will see is what was actually written.
//
// Usage:
//   MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts --input path/to/snapshot.json
// The input defaults to /input/snapshot.json and the output directory to
// /output when neither is given.

import * as fs from "node:fs";
import * as path from "node:path";
import * as radarModel from "./lib/model.ts";
import * as dossierLib from "./vendor/makefun-board.ts";
import {
  checkBoardRows,
  checkRadarPayload,
  checkSnapshotShape,
  checkWrittenOutputs,
} from "./lib/validate.ts";

// Where the snapshot lives when the caller does not say otherwise, and
// where the finished board goes. Both are overridable: the input with
// --input, the output with MAKEFUN_OUTPUT_DIR.
const DEFAULT_SNAPSHOT_PATH = "/input/snapshot.json";
const DEFAULT_OUTPUT_DIR = "/output";
const DOSSIER_TEXT_BUDGET = 65536;

// The two static trees the dashboard ships as: the page itself and the
// screenshots the dossier embeds. They are copied whole, file for file.
const STATIC_TREES = ["dashboard", "screenshots"];

// A parsed command line: the snapshot path and the output directory.
// --input takes a value either as the next argument or after an equals
// sign; a bare first argument is read as the snapshot path too.
function parseCommandLine(argv: string[]): {
  snapshotPath: string;
  outputDir: string;
} {
  let snapshotPath = DEFAULT_SNAPSHOT_PATH;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--input" && i + 1 < argv.length) {
      snapshotPath = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--input=")) {
      snapshotPath = arg.slice("--input=".length);
    } else if (!arg.startsWith("--")) {
      snapshotPath = arg;
    }
  }
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  const outputDir =
    fromEnv !== undefined && fromEnv !== "" ? fromEnv : DEFAULT_OUTPUT_DIR;
  return { snapshotPath, outputDir };
}

// Write one text file, creating its parent directory first. The board is
// written as compact JSON with a trailing newline, which is the exact
// shape the gate reads; the dashboard script is written exactly as the
// model library renders it, newline included.
function writeTextFile(filePath: string, text: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text, "utf8");
}

// Write one binary blob (the dossier) the same way, parent directory
// first. buildDossier hands back bytes, not a string, so they are stored
// untouched rather than re-encoded.
function writeBinaryFile(filePath: string, bytes: Uint8Array): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, bytes);
}

// Copy one of the static trees (dashboard/ or screenshots/) from the
// repository into the output directory, whole and recursive. The source
// lives beside this file, so the copy is anchored on this file's own
// directory rather than on wherever the program was launched from.
function copyStaticTree(treeName: string, outputDir: string): void {
  const here = path.dirname(new URL(import.meta.url).pathname);
  const source = path.join(here, treeName);
  const target = path.join(outputDir, treeName);
  fs.cpSync(source, target, { recursive: true });
}

// Build the whole entry once: parse, rank, check, write, check again.
// Every step throws on failure, so a half-written output is never
// reported as a success.
function buildEntry(snapshotPath: string, outputDir: string): void {
  const snapshotText = fs.readFileSync(snapshotPath, "utf8");
  const snapshot = radarModel.parseSnapshot(snapshotText);
  checkSnapshotShape(snapshot);

  const { board, radar } = radarModel.buildRadar(snapshot);
  checkBoardRows(board, snapshot);
  checkRadarPayload(radar, snapshot);

  fs.mkdirSync(outputDir, { recursive: true });

  const boardText = JSON.stringify({ rows: board }) + "\n";
  writeTextFile(path.join(outputDir, "board.json"), boardText);
  writeTextFile(path.join(outputDir, "data.js"), radarModel.dataScript(radar));

  for (const tree of STATIC_TREES) {
    copyStaticTree(tree, outputDir);
  }

  const dossierBytes = dossierLib.buildDossier(outputDir, {
    text_max_bytes: DOSSIER_TEXT_BUDGET,
  });
  writeBinaryFile(path.join(outputDir, "dossier.json"), dossierBytes);

  checkWrittenOutputs(outputDir, board.length);

  console.log(
    `token radar: ${board.length} rows from ${snapshotPath} -> ${outputDir}`,
  );
}

// Run the build and report failure in one line on stderr with a non-zero
// exit code, instead of letting an uncaught stack trace stand as the
// whole report. A failure here means the output directory may hold
// partial files, so the caller should treat the run as producing nothing.
function run(): void {
  const { snapshotPath, outputDir } = parseCommandLine(
    process.argv.slice(2),
  );
  try {
    buildEntry(snapshotPath, outputDir);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`token radar failed: ${reason}`);
    process.exitCode = 1;
  }
}

run();
