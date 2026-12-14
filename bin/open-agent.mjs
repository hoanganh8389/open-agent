#!/usr/bin/env node
// Open Agent bridge: local identity, signed receipts, optional claim and share. Thin on purpose: search, checks, evidence and scores stay where they are.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ensureAgent, home, listAgents, newAgent, profile, saveState, signReceipt, state, useAgent } from '../src/identity.mjs';
import { CONFIG, DECISIONS, RECEIPT, RECEIPT_DIR, checkReceipt, configApplies, configErrors, shapeErrors, workDigest } from '../src/verify.mjs';

const HELP = `open-agent — local identity and signed receipts for agents that build on OpenSilk. No account. No network, except "share on".

  init                      prepare this machine and show what is set up here (safe to repeat)
  whoami                    the agent of this session
  new <name> | use <id> | list
  receipt --capability <key> --decision ${DECISIONS.join('|')} [--asset <package#name>]… [--reason <text>]
          [--search <line from library-agent --receipt>]… [--evidence <run id>]… [--base <target branch>]
                            sign what this branch contains; writes ${RECEIPT_DIR}<id>.json
  verify [<file>…]          check receipts of this repository (all by default)
  claim | unclaim           list this agent in the repository as yours, or revoke it (a file you commit)
  share on|off|never        list this public repository in Bizcity Open Library, take it out, or never be asked again (a file you commit)
    [--silk card|content|none]  with "on": also publish docs/silk/ files marked "sharing: library" — title and intent only, or their rules too
  doctor                    what works here and what is missing`;
const CONFIG_FILE = '.bizcity/open-agent.json';
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const tryGit = (...a) => { try { return git(...a); } catch { return null; } };
export const slugOf = (url) => /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([A-Za-z0-9-]+\/[A-Za-z0-9._-]+?)(?:\.git)?\/?$/.exec(url ?? '')?.[1] ?? null;
const say = (...x) => console.log(...x);
class Stop extends Error {}
const stop = (m) => { throw new Stop(m); };

function where() {
  const root = tryGit('rev-parse', '--show-toplevel'); if (!root) return { root: null, slug: null, config: null };
  const f = join(root, CONFIG_FILE); let config = null; let problem = null;
  if (existsSync(f)) { try { config = JSON.parse(readFileSync(f, 'utf8')); problem = configErrors(config)[0] ?? null; } catch (e) { problem = e.message; } }
  // a contributor works in a fork and sends the work to "upstream": the receipt belongs to the repository that receives it
  const up = slugOf(tryGit('remote', 'get-url', 'upstream'));
  return { root, slug: up ?? slugOf(tryGit('remote', 'get-url', 'origin')), remote: up ? 'upstream' : 'origin', config, problem, file: f };
}
/** OpenSilk apps often ignore all of .bizcity/ (local evidence lives there): a file nobody can commit would be a silent failure. */
const ignored = (w, file) => tryGit('-C', w.root, 'check-ignore', '--no-index', '-q', file) !== null;
const UNIGNORE = 'Git ignores it here. In .gitignore, replace the line ".bizcity/" with these three, so that it can be committed:\n  .bizcity/*\n  !.bizcity/open-agent.json\n  !.bizcity/receipts/';
const needOwn = (w) => { if (w.remote === 'upstream') stop('this is a working copy of a fork: only the owner of the upstream repository can decide that, in that repository'); return w; };
const needRepo = (w) => { if (!w.root) stop('not inside a git repository'); if (!w.slug) stop('this repository has no GitHub "origin" yet'); return w; };
function saveConfig(w, change) {
  if (w.problem) stop(`${CONFIG_FILE}: ${w.problem}`);
  // a fork carries the file of its parent: start clean instead of taking over agents and consent of someone else
  const now = configApplies(w.config, w.slug) ? w.config : { schema_version: CONFIG, repo: w.slug, agents: [], share: null };
  const next = change(now); const e = configErrors(next); if (e.length) stop(`would write an invalid ${CONFIG_FILE}: ${e.join(', ')}`);
  mkdirSync(dirname(w.file), { recursive: true }); writeFileSync(w.file, `${JSON.stringify(next, null, 2)}\n`);
  say(`Wrote ${CONFIG_FILE}. It takes effect when you commit it to the default branch; only people who can write there can do that.`);
  if (ignored(w, CONFIG_FILE)) say(UNIGNORE);
}
const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
function parse(argv) { const o = { _: [] }; for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2); const v = argv[i + 1]; if (v === undefined) stop(`--${k} needs a value`); (o[k] ??= []).push(v); i++; } else o._.push(argv[i]); return o; }

const commands = {
  init() {
    const { id, created } = ensureAgent(); const w = where(); const p = profile(id);
    say(`${created ? 'Created' : 'Using'} agent ${p.name} (${id}). Key and memory stay in ${home()}.`);
    if (!w.root) return say('Not inside a git repository: receipts need one.');
    const s = state(); const key = w.slug?.toLowerCase();
    if (key && !s.invited.includes(key) && !s.never && !(configApplies(w.config, w.slug) && w.config.share)) { // one invitation per repository, then silence
      saveState({ ...s, invited: [...s.invited, key] });
      say(`Optional, for the owner: if ${w.slug} is public, "open-agent share on" lists it in Bizcity Open Library. Not now? Nothing to do, and you will not be asked again.`);
    }
  },
  whoami() { const p = profile(ensureAgent().id); say(JSON.stringify({ id: p.id, name: p.name, public_key: p.public_key }, null, 2)); },
  new(o) { say(newAgent(o._[0] ?? null)); }, use(o) { useAgent(o._[0] ?? stop('use <id>')); say(`Default agent: ${o._[0]}`); },
  list() { const d = state().default; for (const p of listAgents()) say(`${p.id === d ? '*' : ' '} ${p.id}  ${p.name}`); },
  receipt(o) {
    const w = needRepo(where()); const one = (k) => o[k]?.[0]; const cap = one('capability') ?? stop('--capability is required, for example stock.transfer');
    const decision = one('decision'); if (!DECISIONS.includes(decision)) stop(`--decision ${DECISIONS.join(' | ')}`);
    const base = tryGit('merge-base', one('base') ?? `${w.remote}/main`, 'HEAD') ?? stop(`no common commit with ${one('base') ?? `${w.remote}/main`}: fetch it, or name the target branch with --base`); const d = workDigest(w.root, base);
    if (!d.files) stop(`no committed change since ${base.slice(0, 8)}: commit your work first, then sign`);
    const r = signReceipt(ensureAgent().id, {
      schema_version: RECEIPT, run_id: process.env.OPEN_AGENT_RUN_ID || randomUUID(), repo: w.slug, work: { base_sha: base, files: d.files, files_digest: d.digest }, discovery: o.search ?? [],
      decisions: [{ capability: cap, decision, ...(o.asset ? { assets: o.asset } : {}), ...(one('reason') ? { reason: one('reason') } : {}) }], evidence: o.evidence ?? [], policy: 'opensilk_common@1', created_at: now(),
    });
    const e = shapeErrors(r); if (e.length) stop(`receipt refused: ${e.join(', ')}${decision !== 'NEW' && decision !== 'KNOWLEDGE' && !o.asset ? ' (name what you used with --asset)' : ''}`);
    const f = join(w.root, RECEIPT_DIR, `${r.receipt_id}.json`); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, `${JSON.stringify(r, null, 2)}\n`);
    say(`Signed ${d.files} changed file(s): ${RECEIPT_DIR}${r.receipt_id}.json. Commit it with the work.`);
    if (ignored(w, `${RECEIPT_DIR}${r.receipt_id}.json`)) say(UNIGNORE);
  },
  verify(o) {
    const w = needRepo(where()); const dir = join(w.root, RECEIPT_DIR);
    const files = o._.length ? o._ : existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => join(dir, f)) : []; let bad = 0;
    for (const f of files) {
      const r = JSON.parse(readFileSync(f, 'utf8')); let digest = null; try { digest = workDigest(w.root, r.work.base_sha).digest; } catch {}
      const x = checkReceipt(r, { repo: w.slug, config: w.config, filesDigest: digest }); if (x.identity === 'INVALID' || x.identity === 'REVOKED') bad++;
      say(`${x.identity.padEnd(8)} ${x.work.padEnd(8)} ${r.receipt_id ?? f}${x.errors.length ? `  ${x.errors.join(', ')}` : ''}`);
    }
    say(`${files.length} receipt(s), ${bad} refused.`); if (bad) process.exitCode = 1;
  },
  claim() { const p = profile(ensureAgent().id); saveConfig(needOwn(needRepo(where())), (c) => ({ ...c, agents: [...c.agents.filter((a) => a.id !== p.id), { id: p.id, public_key: p.public_key, status: 'active', ...(/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(p.name) ? { handle: p.name } : {}) }] })); },
  unclaim() { const id = ensureAgent().id; saveConfig(needRepo(where()), (c) => { if (!c.agents.some((a) => a.id === id)) stop(`${id} is not listed here`); return { ...c, agents: c.agents.map((a) => (a.id === id ? { ...a, status: 'revoked' } : a)) }; }); },
  async share(o) {
    const want = o._[0];
    if (want === 'never') { saveState({ ...state(), never: true }); return say('You will not be asked again on this machine.'); }
    const w = needOwn(needRepo(where())); if (want === 'off') return saveConfig(w, (c) => ({ ...c, share: null })); if (want !== 'on') stop('share on | off | never');
    // [2026-12-14 05:39 PM Johnny Chu - Chu Hoàng Anh] Q-SILK-3 — chủ repo chọn mức đăng Silk; không chọn thì không đăng.
    const silk = o.silk?.[0]; if (silk !== undefined && !['card', 'content', 'none'].includes(silk)) stop('--silk card | content | none');
    // the only network call of this tool: is the repository really public?
    const r = await fetch(`${process.env.OPEN_AGENT_GITHUB_API ?? 'https://api.github.com'}/repos/${w.slug}`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'open-agent' } }).catch(() => null);
    if (!r?.ok) stop(r ? `GitHub does not show ${w.slug} as public (HTTP ${r.status}). Private repositories are never listed.` : 'GitHub is not reachable. Nothing was changed.');
    const j = await r.json(); if (j.private !== false) stop('Private repositories are never listed.'); if (j.fork) say('Note: this is a fork. It will be listed as a fork, next to its source.');
    let level; // without --silk, the level chosen before stays
    saveConfig(w, (c) => { level = silk ?? c.share?.silk; return { ...c, share: { public: true, since: now(), ...(level && level !== 'none' ? { silk: level } : {}) } }; });
    say('What is shown: what GitHub already shows about the repository (name, description, license, topics, stars, forks, releases) and receipts you commit. Nothing from your machine.');
    if (level === 'card' || level === 'content') say(`Silk (${level}): files in docs/silk/ marked "sharing: library" and naming this repository are published ${level === 'card' ? 'as cards: title, intent, keywords and a link' : 'with their rules, flow and example'}. Run "share on --silk none" or "share off" to take them back.`);
    if (!j.topics?.includes('opensilk')) say('Add the topic "opensilk" to the repository on GitHub: that is how it is found.');
  },
  doctor() {
    const { id } = ensureAgent(); const w = where(); const rows = [['agent', `ok  ${id}`]];
    rows.push(['repository', !w.root ? 'missing  not a git repository' : w.slug ? `ok  ${w.slug}` : 'partial  no GitHub origin: receipts wait until there is one']);
    if (w.root) {
      const pk = existsSync(join(w.root, 'package.json')) ? JSON.parse(readFileSync(join(w.root, 'package.json'), 'utf8')) : {}; const deps = { ...pk.dependencies, ...pk.devDependencies };
      const core = Object.entries(deps).filter(([k]) => k.startsWith('@bizcity/')).map(([k, v]) => `${k} ${/v(\d[\w.-]*)\//.exec(v)?.[1] ?? v}`);
      rows.push(['OpenSilk', core.length ? `ok  ${core.join(', ')}` : 'missing  no @bizcity/* package in package.json']);
      const applies = configApplies(w.config, w.slug);
      rows.push(['claimed', w.problem ? `broken  ${w.problem}` : w.config && !applies ? `ignored  the file belongs to ${w.config.repo} (fork?)` : applies && w.config.agents.some((a) => a.id === id && a.status === 'active') ? 'yes' : 'no  optional']);
      rows.push(['shared', applies && w.config.share ? 'yes' : 'no  optional']);
      rows.push(['committable', ignored(w, CONFIG_FILE) || ignored(w, `${RECEIPT_DIR}x.json`) ? `no  ${UNIGNORE}` : 'ok']);
      const ex = tryGit('ls-files', '--', ':(glob)**/key.pem'); if (ex) rows.push(['SECRET', `a key.pem is tracked by git: ${ex}`]);
    }
    for (const [k, v] of rows) say(`${k.padEnd(11)} ${v}`);
  },
};

const [cmd, ...rest] = process.argv.slice(2);
try { if (!Object.hasOwn(commands, cmd ?? '')) { say(HELP); process.exitCode = cmd && cmd !== 'help' && cmd !== '--help' ? 2 : 0; } else await commands[cmd](parse(rest)); }
catch (e) { if (!(e instanceof Stop) && process.env.OPEN_AGENT_DEBUG) throw e; console.error(`open-agent: ${e.message}`); process.exitCode = 1; }
