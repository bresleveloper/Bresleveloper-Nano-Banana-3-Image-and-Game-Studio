# REG-K1: K1-key on Windows after the path fix, keyless copy

Commit under test: 0fa501d (branch one-main). K1-key was run alone, once, in a detached keyless worktree at 0fa501d under the agent scratchpad. That worktree is removed at the end of the job.

## Gates
| Gate | Command | Result |
|---|---|---|
| 0a | tasklist, findstr /i D2R | nothing printed (findstr exit 1, no match) |
| 0b | netstat, LISTENING on ports 4577-4590 | nothing printed |

## Setup
- 1a: one-main
- 1b: 0fa501d
- 1c: `?? .deployai/`, `?? AGENTS.md`, `?? DEPLOYAI.md`
- 1d: worktree added (detached at 0fa501d)
- 1e: 0fa501d
- 1f: 0 changed files
- 1g: pathToFileURL on lines 12 and 143
- 1h: .env absent; ../.env absent; ../Claude Movies/.env absent

## Run (inside the keyless copy)
- 2a: node v24.18.0
- 2b: `files checked: 54, failures: 0`
- 2c: N0 = 14 lines in logs/calls.jsonl
- 2e: `LOCK TAKEN by KEY-S`, exit 0
- 2f: K1-key.mjs run once, exit 0
- 2g: `27:RESULT: 26 passed, 0 failed`
- 2h: logs/calls.jsonl = 14 lines (equal to N0)
- 2i: `LOCK RELEASED`, exit 0

## K1-key result
| Check | Command | Expected | Observed RESULT line | Exit | Verdict |
|---|---|---|---|---|---|
| K1-key | node build/checks/K1-key.mjs | RESULT: 26 passed, 0 failed; exit 0 | RESULT: 26 passed, 0 failed | 0 | MATCH |

Raw output: C:\Users\Ariel\AppData\Local\Temp\claude\5b17a38425a8b020\37b7b92b-2dab-4098-af72-361eb3bac8a2\scratchpad\reg-k1-out\K1-key.mjs.txt

## Counts
- N0 at start: 14
- End count: 14

## Stop-all (3a, run in the keyless copy)
- nothing to stop.
- listeners left on ports 4577-4590: 0
- hidden Chromes left: 0
- files checked: 54, failures: 0
- logs\calls.jsonl: 14 lines, total $0.5878 (expected: 14 lines, $0.5878)
- exports\: 0 files (expected: 0)

## Node
v24.18.0

## Keyless copy status after the run (3b)
1 changed file: ` M build/reports/STOP-STATE.txt` (rewritten by stop-all in the throwaway copy; not part of this commit)
