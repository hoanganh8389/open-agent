# Contributing

1. Read [AGENTS.md](AGENTS.md). The short version: stay thin, no dependency, no network, the key never leaves the machine.
2. The contract lives in [bizcity-platform](https://github.com/hoanganh8389/bizcity-platform). A change to `src/verify.mjs` starts there.
3. Add a test for each behaviour you promise, then run `BIZCITY_PLATFORM_DIR=../bizcity-platform npm test` on your system.
4. Open a pull request. Sign off your commits (`git commit -s`) if you contribute code you wrote.
