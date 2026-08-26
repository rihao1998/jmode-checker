import type { ScanOutcome } from "./scan.ts";

export type RecordOffense = {
  record: number;
  line: number;
  column: number;
  byte: number;
  message: string;
};

export type FileReport = {
  path: string;
  records: number;
  failures: number;
  fixed: number;
  offenses: RecordOffense[];
};

export function collectOffenses(outcome: ScanOutcome, record: number, firstLine: number): RecordOffense[] {
  return outcome.offenses.map((offense) => ({
    record,
    line: firstLine + offense.line - 1,
    column: offense.column,
    byte: offense.byte,
    message: offense.message,
  }));
}

export function formatOffense(path: string, offense: RecordOffense): string {
  return `${path}:${offense.line}:${offense.column} (byte ${offense.byte}) ${offense.message}`;
}

export function formatSummary(report: FileReport): string {
  const parts = [`${report.records} record${report.records === 1 ? "" : "s"}`];
  if (report.failures > 0) {
    parts.push(`${report.failures} failed`);
  }
  if (report.fixed > 0) {
    parts.push(`${report.fixed} repaired`);
  }
  return `${report.path}: ${parts.join(", ")}`;
}
