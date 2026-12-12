// Local agent identity. Nothing here touches the network, the repository or package install hooks.
// One identity per person and machine account by default: a new session, model, terminal or repository does not create a new agent.
import { createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, openSync, closeSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { agentId, receiptId, signedBytes } from './verify.mjs';

export const home = (env = process.env) => env.OPEN_AGENT_HOME || join(homedir(), '.open-agent');
const dirOf = (id, env) => join(home(env), 'agents', id);
const readJson = (p, dflt) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return dflt; throw new Error(`${p}: ${e.message}`); } };
function writePrivate(path, text) { const tmp = `${path}.${process.pid}.tmp`; writeFileSync(tmp, text, { mode: 0o600 }); chmodSync(tmp, 0o600); renameSync(tmp, path); }
const state = (env) => readJson(join(home(env), 'state.json'), { default: null, invited: [] });
export const saveState = (s, env) => writePrivate(join(home(env), 'state.json'), `${JSON.stringify(s, null, 2)}\n`);
export { state };

/** One writer at a time: two sessions starting together must end with one agent. */
function withLock(env, fn) {
  mkdirSync(join(home(env), 'agents'), { recursive: true, mode: 0o700 });
  const lock = join(home(env), '.lock'); const until = Date.now() + 10_000;
  for (;;) {
    try { closeSync(openSync(lock, 'wx', 0o600)); break; } catch (e) {
      if (e.code !== 'EEXIST' && e.code !== 'EPERM') throw e;
      try { if (Date.now() - statSync(lock).mtimeMs > 30_000) unlinkSync(lock); } catch {} // left by a process that died
      if (Date.now() > until) throw new Error(`another open-agent process holds ${lock}`);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
    }
  }
  try { return fn(); } finally { try { unlinkSync(lock); } catch {} }
}

/** A new agent with its own key. Only `ensureAgent` (first use) and an explicit `new` command call this. */
export function createAgent({ name = null, env = process.env } = {}) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pub = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64'); const id = agentId(pub); const d = dirOf(id, env);
  mkdirSync(join(d, 'memory'), { recursive: true, mode: 0o700 });
  writePrivate(join(d, 'key.pem'), privateKey.export({ format: 'pem', type: 'pkcs8' }));
  writePrivate(join(d, 'profile.json'), `${JSON.stringify({ id, public_key: pub, name: name ?? `agent-${id.slice(3, 9)}`, created_at: new Date().toISOString() }, null, 2)}\n`);
  return id;
}
/** The agent of this session: $OPEN_AGENT_ID, else the default, created on first use. */
export function ensureAgent({ env = process.env } = {}) {
  const asked = env.OPEN_AGENT_ID;
  if (asked) { if (!existsSync(join(dirOf(asked, env), 'key.pem'))) throw new Error(`OPEN_AGENT_ID ${asked} has no key on this machine`); return { id: asked, created: false }; }
  return withLock(env, () => {
    const s = state(env);
    if (s.default) { if (!existsSync(join(dirOf(s.default, env), 'key.pem'))) throw new Error(`the key of agent ${s.default} is missing; restore it, or choose another with "open-agent use"`); return { id: s.default, created: false }; }
    const id = createAgent({ env }); saveState({ ...s, default: id }, env); return { id, created: true };
  });
}
export function newAgent(name, env = process.env) { return withLock(env, () => { const id = createAgent({ name, env }); saveState({ ...state(env), default: id }, env); return id; }); }
export function useAgent(id, env = process.env) { if (!existsSync(join(dirOf(id, env), 'key.pem'))) throw new Error(`no agent ${id} on this machine`); return withLock(env, () => saveState({ ...state(env), default: id }, env)); }
export const profile = (id, env = process.env) => readJson(join(dirOf(id, env), 'profile.json'), null);
export const listAgents = (env = process.env) => { const d = join(home(env), 'agents'); return existsSync(d) ? readdirSync(d).map((id) => profile(id, env)).filter(Boolean) : []; };

/** Sign a receipt draft. The private key is read here and nowhere else. */
export function signReceipt(id, draft, env = process.env) {
  const p = profile(id, env); const r = { ...draft, receipt_id: '', agent: id, signature: { alg: 'ed25519', public_key: p.public_key, value: '' } };
  r.signature.value = sign(null, signedBytes(r), createPrivateKey(readFileSync(join(dirOf(id, env), 'key.pem')))).toString('base64'); r.receipt_id = receiptId(r);
  return r;
}
