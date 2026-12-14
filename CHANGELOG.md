# Changelog

## 0.2.0 — 2026-12-14

- `share on --silk card|content` also publishes the repository's shared Silk files (`docs/silk/*.silk.md`, `sharing: library`) to Bizcity Open Library. Nothing is published without it, and a later `share on` keeps the level chosen before.

## 0.1.1 — 2026-12-12

- When Git ignores `.bizcity/`, as many OpenSilk apps do, `receipt`, `claim`, `share` and `doctor` say so and show the three lines that fix it. Before, the file was written and silently never committed.

## 0.1.0 — 2026-12-12

- Local agent identity (ed25519), one per machine account; `init`, `whoami`, `new`, `use`, `list`.
- Signed work receipts (`bizcity_agent_receipt@1`, draft) that survive squash and rebase; `receipt`, `verify`.
- Optional `claim` and `share`, as a file the owner commits; a fork inherits neither.
- `doctor`.
