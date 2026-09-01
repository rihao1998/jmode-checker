import { readFileSync } from "node:fs";

import { fixNewlines, scanText } from "./scan.ts";
import { collectOffenses, formatOffense, formatSummary } from "./report.ts";
import type { FileReport } from "./report.ts";

type Options = {
  fixNewlines: boolean;
  limit: number;
  json: boolean;
  quiet: boolean;
  paths: string[];
};

const USAGE = [
  "usage: jmode <file...> [options]",
  "",
  "options:",
  "  --fix-newlines   escape raw control characters inside string literals",
  "  --limit <n>      maximum offenses printed per file (default 20)",
  "  --json           emit a JSON report on stdout",
  "  --quiet          print only the summary line",
  "  --help           show this message",
  "",
].join("\n");

export function parseArgs(argv: string[]): Options {
  const options: Options = { fixNewlines: false, limit: 20, json: false, quiet: false, paths: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--fix-newlines") {
      options.fixNewlines = true;
    } else if (arg === "--json") {
      options.json = true;
    } else if (arg === "--quiet") {
      options.quiet = true;
    } else if (arg === "--limit") {
      const next = argv[i + 1];
      const parsed = Number(next);
      if (next === undefined || !Number.isInteger(parsed) || parsed < 1) {
        throw new Error("--limit expects a positive integer");
      }
      options.limit = parsed;
      i += 1;
    } else if (arg.startsWith("-") && arg !== "-") {
      throw new Error(`unknown flag ${arg}`);
    } else {
      options.paths.push(arg);
    }
  }
  if (options.paths.length === 0) {
    throw new Error("at least one file path is required");
  }
  return options;
}

function processFile(path: string, options: Options): FileReport {
  const raw = path === "-" ? readFileSync(0, "utf8") : readFileSync(path, "utf8");
  const repair = options.fixNewlines ? fixNewlines(raw) : { text: raw, fixed: 0 };
  const lines = repair.text.split("\n");
  const report: FileReport = { path, records: 0, failures: 0, fixed: repair.fixed, offenses: [] };
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim().length === 0) {
      continue;
    }
    report.records += 1;
    const outcome = scanText(line);
    if (outcome.ok) {
      continue;
    }
    report.failures += 1;
    for (const offense of collectOffenses(outcome, report.records, index + 1)) {
      report.offenses.push(offense);
    }
  }
  return report;
}

function printReport(report: FileReport, options: Options): void {
  if (options.json) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return;
  }
  if (!options.quiet) {
    for (const offense of report.offenses.slice(0, options.limit)) {
      process.stdout.write(`${formatOffense(report.path, offense)}\n`);
    }
    if (report.offenses.length > options.limit) {
      process.stdout.write(`${report.path}: ${report.offenses.length - options.limit} more offenses suppressed\n`);
    }
  }
  process.stdout.write(`${formatSummary(report)}\n`);
}

export function main(argv: string[]): number {
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(USAGE);
    return 0;
  }
  let options: Options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`jmode: ${(error as Error).message}\n\n${USAGE}`);
    return 2;
  }
  let failures = 0;
  for (const path of options.paths) {
    try {
      const report = processFile(path, options);
      failures += report.failures;
      printReport(report, options);
    } catch (error) {
      process.stderr.write(`jmode: ${path}: ${(error as Error).message}\n`);
      return 2;
    }
  }
  return failures === 0 ? 0 : 1;
}

if (process.argv[1] !== undefined && process.argv[1].endsWith("cli.ts")) {
  process.exitCode = main(process.argv.slice(2));
}
