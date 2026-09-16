# Design notes

## Why byte offsets

Archives are stored as raw JSONL, so a line and column pair is not enough: a record
may contain multibyte characters before the offending token. `jmode` therefore
reports the UTF-8 byte offset of the first offense inside the record, counted from
zero, next to the one-based line and column.

## Duplicate keys

`JSON.parse` keeps the last value for a repeated key and reports nothing. In a model
output archive that silence is a data loss bug, so a small tokenizer walks the record
after parsing and tracks one key set per open object. Arrays are pushed on the same
stack only to keep nesting aligned.

## Newline repair

`--fix-newlines` rewrites raw `\n`, `\r` and `\t` inside string literals as their
two-character escapes. Existing escape sequences are copied verbatim, so a record
that already contains `\n` is never double escaped.

## Known limits

- The scanner is record oriented; a JSON array file is treated as a single record.
- Repair handles control characters only, not unquoted keys or trailing commas.
- Positions for records that fail to parse depend on the runtime error message.
