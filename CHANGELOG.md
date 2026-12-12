# Changelog

## 0.1.1 — 2026-12-12

- When Git ignores `.bizcity/`, as many OpenSilk apps do, `receipt`, `claim`, `share` and `doctor` say so and show the three lines that fix it. Before, the file was written and silently never committed.

## 0.1.0 — 2026-12-12

- Local agent identity (ed25519), one per machine account; `init`, `whoami`, `new`, `use`, `list`.
- Signed work receipts (`bizcity_agent_receipt@1`, draft) that survive squash and rebase; `receipt`, `verify`.
- Optional `claim` and `share`, as a file the owner commits; a fork inherits neither.
- `doctor`.
