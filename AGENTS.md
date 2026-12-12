# AGENTS.md: rules for this repository

Design: bizcity-platform `docs/phases/PHASE-007-ECOSYSTEM-MATURITY/21…23` and ADR-0005.

1. **Stay thin.** No server, database, search, checker or score here. They exist elsewhere; link to them.
2. **No dependency, no install script, no network** outside `share on`. Tests hold all three.
3. **The private key never leaves `~/.open-agent`.** No command prints it. Do not add one.
4. **`src/verify.mjs` is a byte-identical copy** of bizcity-platform `tools/agent-receipt.mjs`. Change it there, then copy it.
5. **Never record a model or vendor name.** The receipt has no field for it, on purpose.
6. **Never name an agent** in commits, pull requests or release notes (R-NO-AI-ATTRIBUTION). Agents are credited only in receipts.
7. Every promise in the README has a test. Change both together.
