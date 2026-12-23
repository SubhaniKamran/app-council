import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Build a Review with defaults; later tasks add more helpers. */
export function r(overrides = {}) {
  return { id: 'x', store: 'apple', rating: 5, title: '', text: '', date: null, version: null, helpful: 0, ...overrides };
}

/** Read a saved fixture from tests/fixtures as JSON. */
export function load(name) {
  return JSON.parse(readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)), 'utf8'));
}

const ok = (body) => ({ ok: true, status: 200, json: async () => body });

/** A fetch stand-in: answers with the body of the first route whose key is a substring of the URL. */
export function fake(routes) {
  return async (url) => {
    for (const [key, body] of Object.entries(routes)) {
      if (String(url).includes(key)) return ok(body);
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
}

/**
 * A fetch stand-in for the review feed: page fixture up to `pagesWithData`,
 * empty fixture after, HTTP 503 from `failFromPage` on. URLs go into `calls`.
 */
export function fakeFeed({ pagesWithData = 0, failFromPage = Infinity, calls = [], emptyPage1Calls = 0 } = {}) {
  let page1Calls = 0;
  return async (url) => {
    calls.push(String(url));
    const page = Number(/page=(\d+)/.exec(url)?.[1]);
    if (page === 1 && page1Calls++ < emptyPage1Calls) return ok(load('apple-feed-empty.json'));
    if (page >= failFromPage) return { ok: false, status: 503, json: async () => ({}) };
    return ok(load(page <= pagesWithData ? 'apple-feed-page.json' : 'apple-feed-empty.json'));
  };
}

/** Call `main` with captured output. @returns {Promise<{code:number, out:string, err:string}>} */
export async function run(argv, deps = {}) {
  const { main } = await import('../reviews.mjs');
  let out = '';
  let err = '';
  const code = await main(argv, { ...deps, stdout: (s) => { out += s; }, stderr: (s) => { err += s; } });
  return { code, out, err };
}

let tmpDir;
/** A path inside one temp folder shared by this test process (parents not created). */
export function tmp(path) {
  tmpDir ??= mkdtempSync(join(tmpdir(), 'app-council-'));
  return join(tmpDir, path);
}

const PLUGIN_ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** Read a plugin file (path relative to the plugin root) as JSON. */
export function readJson(path) {
  return JSON.parse(readFileSync(join(PLUGIN_ROOT, path), 'utf8'));
}

/** Read a plugin markdown file; split `---` frontmatter (`key: value` lines) from the body. */
export function readMd(path) {
  const text = readFileSync(join(PLUGIN_ROOT, path), 'utf8').replace(/\r\n/g, '\n');
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!m) return { front: {}, body: text };
  const front = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) front[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return { front, body: m[2] };
}
