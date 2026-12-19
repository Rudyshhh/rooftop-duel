import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { Script, createContext } from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('the booth build is a self-contained classic script with the original font', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'rooftop-build-'));
  try {
    execFileSync(process.execPath, [path.join(root, 'tools', 'build.mjs'), dir], { cwd: root });
    const html = await readFile(path.join(dir, 'rooftop-duel.html'), 'utf8');
    const font = await readFile(path.join(root, 'fonts', 'baloo.woff2'));
    assert.doesNotMatch(html, /\bimport\b/i);
    assert.doesNotMatch(html, /https?:\/\//i);
    const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
    assert.doesNotMatch(markup, /<[^>]*\b(?:src|href)\s*=|<link\b/i);
    const urls = [...markup.matchAll(/url\(\s*['"]?([^)'"\s]+)/gi)].map(m => m[1]);
    assert.deepEqual(urls, ['data:font/woff2;base64,' + font.toString('base64')]);
    const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)];
    assert.equal(scripts.length, 1);
    assert.equal(scripts[0][1].trim(), '');
    const script = new Script(scripts[0][2]);

    const handlers = {}, text = [], store = new Map();
    const gradient = { addColorStop() {} };
    const g = new Proxy({}, { get: (o, k) => o[k] || (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => gradient : k === 'fillText' ? t => text.push(t) : () => {}) });
    const canvas = { getContext: () => g, addEventListener() {} };
    let full = 0;
    const context = createContext({
      window: {}, location: { protocol: 'file:', search: '?test&seed=123' }, innerWidth: 1920, innerHeight: 1080, devicePixelRatio: 1,
      localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
      document: { hidden: false, getElementById: () => canvas, createElement: () => canvas, fonts: { load: () => Promise.resolve() }, documentElement: { requestFullscreen: () => { full++; return Promise.resolve(); } } },
      navigator: {}, URLSearchParams, performance, setTimeout,
      addEventListener: (name, fn) => (handlers[name] ||= []).push(fn)
    });
    script.runInContext(context);
    await new Promise(resolve => setImmediate(resolve));
    const { st, run } = context.window.__rd;
    assert.equal(st.mode, 'attract');
    run(0.1); assert.ok(text.includes('ROOFTOP DUEL'));
    const key = (code, extra = {}) => handlers.keydown.forEach(fn => fn({ code, preventDefault() {}, ...extra }));
    key('KeyO', { ctrlKey: true, shiftKey: true }); assert.equal(st.op, true);
    key('KeyF'); assert.equal(full, 1);
    key('Escape'); assert.equal(st.op, false);
    key('KeyA'); run(0.1); assert.equal(st.mode, 'join');
    key('KeyL'); run(0.1); assert.equal(st.mode, 'play');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});