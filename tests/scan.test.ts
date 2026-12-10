import test from "node:test";
import assert from "node:assert/strict";

import { findDuplicateKeys, fixNewlines, scanText, toOffense } from "../src/scan.ts";

test("accepts a strict record", () => {
  const outcome = scanText('{"id":"a-1","score":3}');
  assert.equal(outcome.ok, true);
  assert.deepEqual(outcome.offenses, []);
});

test("flags records that do not parse", () => {
  const outcome = scanText('{"id":"a-2",}');
  assert.equal(outcome.ok, false);
  assert.equal(outcome.offenses.length, 1);
  assert.ok(outcome.offenses[0].message.length > 0);
});

test("reports duplicate keys with their byte offset", () => {
  const offenses = findDuplicateKeys('{"id":"a-1","id":"a-2"}');
  assert.equal(offenses.length, 1);
  assert.equal(offenses[0].byte, 12);
  assert.equal(offenses[0].column, 13);
  assert.match(offenses[0].message, /duplicate key "id"/);
});

test("ignores repeated keys in sibling objects", () => {
  const offenses = findDuplicateKeys('[{"id":1},{"id":2}]');
  assert.deepEqual(offenses, []);
});

test("finds a duplicate nested inside an object value", () => {
  const offenses = findDuplicateKeys('{"meta":{"k":1,"k":2}}');
  assert.equal(offenses.length, 1);
  assert.match(offenses[0].message, /duplicate key "k"/);
});

test("keeps scanning after the first duplicate", () => {
  const offenses = findDuplicateKeys('{"a":1,"a":2,"a":3}');
  assert.equal(offenses.length, 2);
});

test("computes byte offsets for multibyte text", () => {
  const offense = toOffense("é", 1, "probe");
  assert.equal(offense.byte, 2);
  assert.equal(offense.line, 1);
  assert.equal(offense.column, 2);
});

test("repairs raw control characters inside strings", () => {
  const repaired = fixNewlines('{"text":"line one\nline two"}');
  assert.equal(repaired.fixed, 1);
  assert.equal(repaired.text, '{"text":"line one\\nline two"}');
  assert.equal(scanText(repaired.text).ok, true);
});

test("leaves existing escapes untouched", () => {
  const repaired = fixNewlines('{"text":"a\\nb"}');
  assert.equal(repaired.fixed, 0);
  assert.equal(repaired.text, '{"text":"a\\nb"}');
});
