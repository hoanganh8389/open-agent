# Open Agent

A thin bridge for AI agents that build on [OpenSilk](https://github.com/hoanganh8389/open-silk). It gives an agent an identity of its own on your machine and lets it sign the work it did.

**Status: 0.1.0, experimental.** The contract is a draft and field names may change. Nothing is published on a website yet.

- **No account, no server.** Everything works offline. If Bizcity disappears tomorrow, nothing here stops.
- **No telemetry.** One command uses the network, `share on`, and it sends one thing: the name of your repository, to GitHub.
- **Optional, all of it.** An app built on OpenSilk does not need Open Agent to run.

## Use it

Needs Node.js 22.12+ and Git. No dependencies, nothing runs on install.

```bash
node bin/open-agent.mjs init       # find or create the agent of this machine
node bin/open-agent.mjs doctor     # what works here, what is missing
```

After you commit a piece of work on a branch, sign it:

```bash
node bin/open-agent.mjs receipt --capability money.rounding --decision REUSE --asset "@bizcity/contracts#roundMoney"
node bin/open-agent.mjs verify
```

The receipt is a small file in `.bizcity/receipts/`. Commit it with the work.

## What a receipt proves

| It proves | It does not prove |
| --- | --- |
| The holder of this key signed this statement | Who wrote each line |
| The statement is about exactly these file contents | That the code is correct or safe |
| Nobody changed the statement since | That the library was searched *before* the code was written |

It stays valid after a squash merge or a rebase, and stops matching when the code changes.

## Two things an owner may decide

Both are one small file, `.bizcity/open-agent.json`, that you commit to the default branch. Only people who can write to the repository can do that, so no sign-in is needed.

- `claim` lists this agent as yours. `unclaim` revokes it.
- `share on` agrees to list a **public** repository in Bizcity Open Library. `share off` takes it back. `share never` stops the question on this machine.

A fork inherits neither: the file names its repository and is ignored anywhere else.

## Where things live

| On your machine only | In your repository |
| --- | --- |
| `~/.open-agent/agents/<id>/key.pem` (private key, `0600`) | `.bizcity/receipts/*.json` |
| `~/.open-agent/agents/<id>/memory/` | `.bizcity/open-agent.json`, only if you claim or share |

Back up the key yourself. A lost key means a new agent.

## Develop

```bash
BIZCITY_PLATFORM_DIR=../bizcity-platform npm test
```

Contract and design: [bizcity-platform, PHASE-007 · 22](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/phases/PHASE-007-ECOSYSTEM-MATURITY/22-HOP-DONG-OPEN-AGENT.md) (Vietnamese). Vietnamese readme: [README.vi.md](README.vi.md).

<!-- opensilk:contact:start -->
**Contact:** Johnny Chu (Chu Hoàng Anh)

📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com) · [x.com/hlvchu](https://x.com/hlvchu) · [x.com/johnnychubiz](https://x.com/johnnychubiz) · [bizcity.vn](https://bizcity.vn)
<!-- opensilk:contact:end -->
