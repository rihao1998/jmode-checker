/**
 * Strict JSON scanning for model output archives.
 *
 * Two failure modes matter here: text that is not JSON at all, and text that
 * parses but is not faithful to the source. Both are reported as byte offsets
 * so a caller can slice the offending record out of the archive.
 */

export type Offense = {
  offset: number;
  line: number;
  column: number;
  byte: number;
  message: string;
};

export type ScanOutcome = {
  ok: boolean;
  value: unknown;
  offenses: Offense[];
};

type Token = {
  kind: "string" | "number" | "word" | "punct";
  raw: string;
  start: number;
};

type Frame = {
  kind: "object" | "array";
  keys: Set<string>;
  expectKey: boolean;
};

const PUNCTUATION = "{}[]:,";

const CONTROL_ESCAPES: Record<string, string> = {
  "\n": "\\n",
  "\r": "\\r",
  "\t": "\\t",
};

function isWhitespace(ch: string): boolean {
  return ch === " " || ch === "\t" || ch === "\n" || ch === "\r";
}

export function toOffense(text: string, offset: number, message: string): Offense {
  const clamped = Math.max(0, Math.min(offset, text.length));
  const prefix = text.slice(0, clamped);
  const lastBreak = prefix.lastIndexOf("\n");
  return {
    offset: clamped,
    line: prefix.split("\n").length,
    column: clamped - lastBreak,
    byte: Buffer.byteLength(prefix, "utf8"),
    message,
  };
}

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (isWhitespace(ch)) {
      i += 1;
      continue;
    }
    if (ch === '"') {
      const start = i;
      i += 1;
      while (i < text.length) {
        if (text[i] === "\\") {
          i += 2;
          continue;
        }
        if (text[i] === '"') {
          i += 1;
          break;
        }
        i += 1;
      }
      tokens.push({ kind: "string", raw: text.slice(start, i), start });
      continue;
    }
    if (PUNCTUATION.includes(ch)) {
      tokens.push({ kind: "punct", raw: ch, start: i });
      i += 1;
      continue;
    }
    const start = i;
    while (i < text.length && !isWhitespace(text[i]) && !PUNCTUATION.includes(text[i]) && text[i] !== '"') {
      i += 1;
    }
    const raw = text.slice(start, i);
    tokens.push({ kind: /^[-0-9]/.test(raw) ? "number" : "word", raw, start });
  }
  return tokens;
}

export function findDuplicateKeys(text: string): Offense[] {
  const stack: Frame[] = [];
  const offenses: Offense[] = [];
  for (const token of tokenize(text)) {
    const top = stack[stack.length - 1];
    if (token.kind === "punct") {
      if (token.raw === "{") {
        stack.push({ kind: "object", keys: new Set<string>(), expectKey: true });
      } else if (token.raw === "[") {
        stack.push({ kind: "array", keys: new Set<string>(), expectKey: false });
      } else if (token.raw === "}" || token.raw === "]") {
        stack.pop();
      } else if (token.raw === "," && top !== undefined && top.kind === "object") {
        top.expectKey = true;
      }
      continue;
    }
    if (top !== undefined && top.kind === "object" && top.expectKey && token.kind === "string") {
      const key = JSON.parse(token.raw) as string;
      if (top.keys.has(key)) {
        offenses.push(toOffense(text, token.start, `duplicate key ${JSON.stringify(key)}`));
      } else {
        top.keys.add(key);
      }
      top.expectKey = false;
    }
  }
  return offenses;
}

function normalizeMessage(message: string): string {
  const trimmed = message.replace(/\s+(?:in JSON )?at position \d+.*$/s, "");
  const text = trimmed.length === 0 ? message : trimmed;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function offsetFromMessage(message: string): number {
  const match = /position (\d+)/.exec(message);
  return match === null ? 0 : Number(match[1]);
}

export function scanText(text: string): ScanOutcome {
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      value: undefined,
      offenses: [toOffense(text, offsetFromMessage(message), normalizeMessage(message))],
    };
  }
  const offenses = findDuplicateKeys(text);
  return { ok: offenses.length === 0, value, offenses };
}

export function fixNewlines(text: string): { text: string; fixed: number } {
  let out = "";
  let fixed = 0;
  let inString = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString && ch === "\\") {
      out += text.slice(i, i + 2);
      i += 1;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      out += ch;
      continue;
    }
    const escape = inString ? CONTROL_ESCAPES[ch] : undefined;
    if (escape !== undefined) {
      out += escape;
      fixed += 1;
      continue;
    }
    out += ch;
  }
  return { text: out, fixed };
}
