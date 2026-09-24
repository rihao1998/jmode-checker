# jmode-checker

`jmode` is a strict JSON gate for recorded model output. It reads JSONL archives,
parses every record, and reports the first offending position as line, column and
byte offset inside the record. Raw control characters inside string literals can be
repaired before parsing with `--fix-newlines`.

## Quick start

```sh
node --experimental-strip-types src/cli.ts archive.jsonl
```

No dependencies; Node 22 or newer.

## Flags

| Flag | Argument | Default | Effect |
| --- | --- | --- | --- |
| `--fix-newlines` | none | off | Escape raw control characters inside string literals before parsing |
| `--limit` | integer | `20` | Maximum offenses printed per file |
| `--json` | none | off | Print one JSON report per file instead of text lines |
| `--quiet` | none | off | Suppress offense lines, keep the summary |
| `--help` | none | off | Print usage and exit `0` |

Positional arguments are file paths; `-` reads standard input. At least one path is
required.

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Every record parsed strictly |
| `1` | At least one record failed |
| `2` | Usage error or unreadable path |

## Sample input and output

`archive.jsonl`:

```json
{"id":"a-1","text":"ok"}
{"id":"a-2","id":"a-3","text":"repeat"}
```

```
$ jmode archive.jsonl
archive.jsonl:2:13 (byte 12) duplicate key "id"
archive.jsonl: 2 records, 1 failed
$ echo $?
1
```

`JSON.parse` keeps the last value and says nothing; `jmode` rejects the record because
the archive no longer maps one key to one value.

## Newline repair

A record whose string literal spans a raw line break:

```
{"id":"a-4","text":"line one
line two"}
```

```
$ jmode archive.jsonl --fix-newlines
archive.jsonl: 3 records, 1 repaired
```

Repair rewrites the control character as `\n` and leaves existing escapes untouched.

## Tests

```sh
node --experimental-strip-types --test tests/
```
