# Changelog

## 0.1.0 — 2026-12-12

- Local agent identity (ed25519), one per machine account; `init`, `whoami`, `new`, `use`, `list`.
- Signed work receipts (`bizcity_agent_receipt@1`, draft) that survive squash and rebase; `receipt`, `verify`.
- Optional `claim` and `share`, as a file the owner commits; a fork inherits neither.
- `doctor`.
