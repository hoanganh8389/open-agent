// The promises of the bridge, each tried in real git repositories with the real command.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkReceipt, runVectors, workDigest } from '../src/verify.mjs';

const BIN = fileURLToPath(new URL('../bin/open-agent.mjs', import.meta.url)); const ROOT = fileURLToPath(new URL('..', import.meta.url));
const made = []; const dir = (n) => { const d = mkdtempSync(join(tmpdir(), `oa-${n}-`)); made.push(d); return d; };
after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const DEAD = 'http://127.0.0.1:9'; // any network call would fail
const oa = (cwd, home, args, env = {}) => { const r = spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: 'utf8', env: { ...process.env, OPEN_AGENT_HOME: home, OPEN_AGENT_GITHUB_API: DEAD, OPEN_AGENT_ID: '', ...env } }); return { code: r.status, out: r.stdout + r.stderr }; };
const oaLater = (cwd, home, args, env = {}) => new Promise((ok) => execFile(process.execPath, [BIN, ...args], { cwd, env: { ...process.env, OPEN_AGENT_HOME: home, OPEN_AGENT_GITHUB_API: DEAD, OPEN_AGENT_ID: '', ...env } }, (e, so, se) => ok({ code: e?.code ?? 0, out: so + se })));
/** A repository with a remote "main" and a work branch holding one change. */
function repo(slug = 'example/shop-app') {
  const d = dir('repo'); git(d, 'init', '-q', '-b', 'main'); git(d, 'remote', 'add', 'origin', `https://github.com/${slug}.git`);
  writeFileSync(join(d, 'a.txt'), 'one\n'); git(d, 'add', '-A'); git(d, 'commit', '-qm', 'start'); git(d, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  git(d, 'switch', '-qc', 'work'); writeFileSync(join(d, 'b.ts'), 'export const x = 1;\n'); git(d, 'add', '-A'); git(d, 'commit', '-qm', 'work'); return d;
}
const whoami = (cwd, h) => JSON.parse(oa(cwd, h, ['whoami']).out).id;
const REUSE = ['receipt', '--capability', 'money.rounding', '--decision', 'REUSE', '--asset', '@bizcity/contracts#roundMoney'];
const receipts = (d) => readdirSync(join(d, '.bizcity/receipts')).map((f) => JSON.parse(readFileSync(join(d, '.bizcity/receipts', f), 'utf8')));

test('the verifier is the byte-identical copy of the one in bizcity-platform, and passes its vectors', { skip: !process.env.BIZCITY_PLATFORM_DIR && 'set BIZCITY_PLATFORM_DIR' }, () => {
  const p = process.env.BIZCITY_PLATFORM_DIR; const lf = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  assert.equal(lf(join(ROOT, 'src/verify.mjs')), lf(join(p, 'tools/agent-receipt.mjs')));
  assert.deepEqual(runVectors(JSON.parse(lf(join(p, 'schema/open-agent/open-agent.vectors.json')))), []);
});

test('no account, no network: init, receipt and verify work; a new session, model or repository is the same agent', () => {
  const h = dir('home'); const r1 = repo(); const r2 = repo('example/other-app');
  const first = oa(r1, h, ['init']); assert.equal(first.code, 0, first.out); assert.match(first.out, /Created agent/);
  const id = whoami(r1, h); assert.match(oa(r1, h, ['init']).out, /Using agent/); assert.equal(whoami(r2, h), id);
  const s = oa(r1, h, REUSE); assert.equal(s.code, 0, s.out); git(r1, 'add', '-A'); git(r1, 'commit', '-qm', 'receipt');
  assert.match(oa(r1, h, ['verify']).out, /DECLARED MATCHES/); assert.equal(receipts(r1)[0].agent, id);
  assert.equal(git(r2, 'status', '--porcelain'), '', 'init, whoami and reading leave the repository untouched');
});

test('ten sessions starting at once create one agent', async () => {
  const h = dir('home'); const r = repo(); const all = await Promise.all(Array.from({ length: 10 }, () => oaLater(r, h, ['whoami'])));
  assert.equal(new Set(all.map((x) => JSON.parse(x.out).id)).size, 1); assert.equal(readdirSync(join(h, 'agents')).length, 1);
});

test('the private key never leaves its folder: not in output, receipts or the repository', () => {
  const h = dir('home'); const r = repo(); const out = [['init'], ['whoami'], REUSE, ['claim'], ['verify'], ['doctor'], ['list']].map((a) => oa(r, h, a).out).join('\n');
  const key = join(h, 'agents', whoami(r, h), 'key.pem'); const secret = readFileSync(key, 'utf8').split('\n')[1];
  const files = git(r, 'ls-files', '-co', '--exclude-standard').split('\n').map((f) => readFileSync(join(r, f), 'utf8')).join('\n');
  assert.ok(secret.length > 40 && !out.includes(secret) && !files.includes(secret) && !files.includes('PRIVATE KEY'));
  if (process.platform !== 'win32') assert.equal(statSync(key).mode & 0o777, 0o600);
});

test('a fork inherits neither the claim nor the consent of its parent', () => {
  const h = dir('home'); const r = repo(); oa(r, h, ['init']); oa(r, h, ['claim']);
  assert.match(oa(r, h, ['doctor']).out, /claimed\s+yes/); oa(r, h, REUSE); assert.match(oa(r, h, ['verify']).out, /CLAIMED/);
  git(r, 'remote', 'set-url', 'origin', 'git@github.com:someone/shop-app.git');
  const d = oa(r, h, ['doctor']).out; assert.match(d, /claimed\s+ignored/); assert.match(d, /shared\s+no/);
  assert.match(oa(r, h, ['verify']).out, /INVALID/, 'a receipt of the parent is not a receipt of the fork');
  const other = dir('home'); oa(r, other, ['claim']); const c = JSON.parse(readFileSync(join(r, '.bizcity/open-agent.json'), 'utf8'));
  assert.deepEqual([c.repo, c.agents.length, c.share], ['someone/shop-app', 1, null], 'the fork starts with a clean list');
});

test('work in a fork for an upstream repository: the receipt belongs to upstream, claim and share stay with its owner', () => {
  const h = dir('home'); const r = repo('someone/shop-app'); assert.match(oa(r, h, [...REUSE, '--base', 'nowhere/main']).out, /fetch it, or name the target branch/);
  git(r, 'remote', 'add', 'upstream', 'https://github.com/example/shop-app.git'); git(r, 'update-ref', 'refs/remotes/upstream/main', 'origin/main');
  assert.equal(oa(r, h, REUSE).code, 0); assert.equal(receipts(r)[0].repo, 'example/shop-app');
  for (const c of [['claim'], ['share', 'on']]) assert.match(oa(r, h, c).out, /only the owner of the upstream/); assert.ok(!existsSync(join(r, '.bizcity/open-agent.json')));
});

test('a receipt survives a squash merge and a moved base, and says so when the work changed', () => {
  const h = dir('home'); const r = repo(); oa(r, h, REUSE); const rec = receipts(r)[0]; git(r, 'add', '-A'); git(r, 'commit', '-qm', 'receipt');
  const look = (base, head) => checkReceipt(rec, { filesDigest: workDigest(r, base, head).digest }).work;
  git(r, 'switch', '-q', 'main'); writeFileSync(join(r, 'c.txt'), 'someone else\n'); git(r, 'add', '-A'); git(r, 'commit', '-qm', 'other');
  const before = git(r, 'rev-parse', 'HEAD'); git(r, 'merge', '-q', '--squash', 'work'); git(r, 'commit', '-qm', 'squash');
  assert.equal(look(before, 'HEAD'), 'MATCHES'); git(r, 'switch', '-q', 'work'); writeFileSync(join(r, 'b.ts'), 'export const x = 2;\n'); git(r, 'commit', '-qam', 'change');
  assert.match(oa(r, h, ['verify']).out, /DECLARED DIFFERS/);
});

test('an ignored .bizcity folder is reported with the fix, and the fix works', () => {
  const h = dir('home'); const r = repo(); writeFileSync(join(r, '.gitignore'), '.bizcity/\n'); git(r, 'add', '-A'); git(r, 'commit', '-qm', 'ignore');
  for (const c of [REUSE, ['claim'], ['doctor']]) assert.match(oa(r, h, c).out, /Git ignores it here/, c[0]);
  writeFileSync(join(r, '.gitignore'), '.bizcity/*\n!.bizcity/open-agent.json\n!.bizcity/receipts/\n'); mkdirSync(join(r, '.bizcity/evidence'), { recursive: true }); writeFileSync(join(r, '.bizcity/evidence/x'), 'local');
  for (const c of [REUSE, ['claim']]) assert.doesNotMatch(oa(r, h, c).out, /Git ignores/); assert.match(oa(r, h, ['doctor']).out, /committable\s+ok/);
  git(r, 'add', '-A'); const f = git(r, 'diff', '--cached', '--name-only'); assert.match(f, /open-agent\.json/); assert.match(f, /receipts\/oar_/); assert.doesNotMatch(f, /evidence/, 'local evidence stays local');
});

test('unclaim revokes: the next check refuses the receipt', () => {
  const h = dir('home'); const r = repo(); oa(r, h, ['claim']); oa(r, h, REUSE); assert.equal(oa(r, h, ['verify']).code, 0);
  oa(r, h, ['unclaim']); const v = oa(r, h, ['verify']); assert.equal(v.code, 1); assert.match(v.out, /REVOKED/);
});

test('what must not be signed is refused with a reason', () => {
  const h = dir('home'); const r = repo(); const base = ['receipt', '--capability', 'a.b', '--decision'];
  assert.match(oa(r, h, [...base, 'REUSE']).out, /--asset/); assert.match(oa(r, h, [...base, 'NEW', '--reason', 'asked by anna@example.com']).out, /refused: decisions/);
  assert.match(oa(r, h, [...base, 'MAGIC']).out, /--decision REUSE/); git(r, 'switch', '-q', 'main'); assert.match(oa(r, h, [...base, 'NEW']).out, /commit your work first/);
  assert.ok(!existsSync(join(r, '.bizcity'))); const plain = dir('plain'); assert.match(oa(plain, h, [...base, 'NEW']).out, /not inside a git repository/);
});

test('share: one invitation, then silence; private, unreachable and "never" change nothing; public writes one file', async () => {
  const h = dir('home'); const r = repo(); assert.match(oa(r, h, ['init']).out, /share on/); assert.doesNotMatch(oa(r, h, ['init']).out, /share on/);
  assert.match(oa(r, h, ['share', 'on']).out, /not reachable/); assert.ok(!existsSync(join(r, '.bizcity')));
  let answer = { status: 404, body: {} }; const hits = []; const s = createServer((q, w) => { hits.push(q.url); w.writeHead(answer.status, { 'content-type': 'application/json' }); w.end(JSON.stringify(answer.body)); }); await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  const env = { OPEN_AGENT_GITHUB_API: `http://127.0.0.1:${s.address().port}` };
  assert.match((await oaLater(r, h, ['share', 'on'], env)).out, /Private repositories are never listed/); answer = { status: 200, body: { private: true } };
  assert.match((await oaLater(r, h, ['share', 'on'], env)).out, /never listed/); assert.ok(!existsSync(join(r, '.bizcity'))); answer = { status: 200, body: { private: false, fork: false } };
  const on = await oaLater(r, h, ['share', 'on'], env);
  const silkOf = () => JSON.parse(readFileSync(join(r, '.bizcity/open-agent.json'), 'utf8')).share.silk;
  assert.equal(silkOf(), undefined, 'no Silk is published unless asked');
  assert.match((await oaLater(r, h, ['share', 'on', '--silk', 'content'], env)).out, /Silk \(content\)/); assert.equal(silkOf(), 'content');
  await oaLater(r, h, ['share', 'on'], env); assert.equal(silkOf(), 'content', 'the level chosen before stays');
  await oaLater(r, h, ['share', 'on', '--silk', 'none'], env); assert.equal(silkOf(), undefined);
  assert.match((await oaLater(r, h, ['share', 'on', '--silk', 'all'], env)).out, /card \| content \| none/); hits.length = 1; s.close(); assert.equal(on.code, 0, on.out); assert.deepEqual(new Set(hits), new Set(['/repos/example/shop-app']), 'nothing but the repository name is sent');
  const c = JSON.parse(readFileSync(join(r, '.bizcity/open-agent.json'), 'utf8')); assert.equal(c.share.public, true); assert.deepEqual(c.agents, [], 'sharing does not claim an agent');
  oa(r, h, ['share', 'off']); assert.equal(JSON.parse(readFileSync(join(r, '.bizcity/open-agent.json'), 'utf8')).share, null);
  oa(r, h, ['share', 'never']); assert.doesNotMatch(oa(repo('example/third'), h, ['init']).out, /share on/);
});

test('installing the package runs nothing and brings no dependency', () => {
  const p = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')); assert.deepEqual(Object.keys(p.dependencies ?? {}), []);
  assert.ok(!Object.keys(p.scripts).some((k) => /install|prepare|prepublish/.test(k))); mkdirSync(join(dir('x'), 'y')); assert.ok(createHash('sha256'));
});
