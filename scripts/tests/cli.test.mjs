import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { r, run, tmp } from './helpers.mjs';

const apple = (fn) => ({ apple: { fetchAppleReviews: fn } });
const readOut = (p) => JSON.parse(readFileSync(p, 'utf8'));

// Calling process.exit() with fetch handles still open crashes Node on Windows.
test('the entry point sets the exit code and never calls process.exit', () => {
  const cli = fileURLToPath(new URL('../reviews.mjs', import.meta.url));
  const preload = new URL('./fixtures/forbid-exit.mjs', import.meta.url).href;
  const spawn = (args) => spawnSync(process.execPath, ['--import', preload, cli, ...args], { encoding: 'utf8' });
  const ok = spawn(['slug', 'My App']);
  assert.equal(ok.stderr, '');
  assert.equal(ok.stdout, 'my-app\n');
  assert.equal(ok.status, 0);
  const bad = spawn([]);
  assert.match(bad.stderr, /usage/);
  assert.equal(bad.status, 2);
});

test('slug', async () => {
  const { code, out } = await run(['slug', 'My: App?']);
  assert.equal(code, 0);
  assert.equal(out.trim(), 'my-app');
});

test('search prints hits as JSON', async () => {
  const hits = [{ store: 'apple', appId: '1', name: 'A', developer: 'D', rating: 4, ratingCount: 2, url: 'u' }];
  let seen;
  const { code, out } = await run(['search', '--store', 'apple', '--term', 'habit', '--limit', '3'],
    { apple: { searchApple: async (term, o) => { seen = [term, o]; return hits; } } });
  assert.equal(code, 0);
  assert.deepEqual(JSON.parse(out), hits);
  assert.deepEqual(seen, ['habit', { country: 'us', limit: 3 }]);
});

test('fetch writes a selection file', async () => {
  const p = tmp('a/b/r.json');
  const { code, out } = await run(['fetch', '--store', 'apple', '--app', '1', '--out', p],
    apple(async () => [r({ id: 'a', rating: 5 }), r({ id: 'b', rating: 1 })]));
  assert.equal(code, 0);
  const j = readOut(p);
  assert.deepEqual(j.counts, { total: 2, positive: 1, negative: 1, mixed: 0 });
  assert.equal(j.store, 'apple'); assert.equal(j.appId, '1'); assert.equal(j.country, 'us');
  assert.ok(j.fetchedAt);
  assert.deepEqual(j.warnings, []);
  assert.deepEqual(j.kept, { total: 2, positive: 1, negative: 1, mixed: 0 });
  assert.deepEqual(JSON.parse(out), { out: p, counts: j.counts, kept: j.kept, warnings: [] });
});

test('zero reviews still exits 0', async () => {
  const { code } = await run(['fetch', '--store', 'apple', '--app', '1', '--out', tmp('z.json')], apple(async () => []));
  assert.equal(code, 0);
  assert.equal(readOut(tmp('z.json')).counts.total, 0);
});

test('fetch failure exits 1 with json error and writes nothing', async () => {
  const { code, err } = await run(['fetch', '--store', 'play', '--app', 'com.x', '--out', tmp('p.json')],
    { play: { fetchPlayReviews: async () => { throw new Error('parse failed'); } } });
  assert.equal(code, 1);
  assert.deepEqual(JSON.parse(err), { error: 'parse failed', store: 'play', app: 'com.x' });
  assert.ok(!existsSync(tmp('p.json')));
});

test('bad usage exits 2', async () => {
  assert.equal((await run(['fetch', '--store', 'amazon', '--app', '1', '--out', 'x'])).code, 2);
  assert.equal((await run(['fetch', '--store', 'apple'])).code, 2);
  assert.equal((await run(['search', '--store', 'apple'])).code, 2);
  assert.equal((await run(['fetch', '--bogus'])).code, 2);
  const none = await run([]);
  assert.equal(none.code, 2);
  assert.match(none.err, /usage/);
});

test('non-numeric or non-positive --max and --limit exit 2', async () => {
  const base = ['fetch', '--store', 'apple', '--app', '1', '--out', tmp('m.json')];
  for (const bad of ['abc', '0', '-5', '1.5']) {
    assert.equal((await run([...base, '--max', bad], apple(async () => []))).code, 2, `--max ${bad}`);
  }
  assert.equal((await run(['search', '--store', 'apple', '--term', 'x', '--limit', '0'])).code, 2);
  assert.ok(!existsSync(tmp('m.json')));
});

test('--max above 300 is clamped to 300', async () => {
  let seen;
  await run(['fetch', '--store', 'apple', '--app', '1', '--out', tmp('c.json'), '--max', '1000'],
    apple(async (_id, o) => { seen = o; return []; }));
  assert.equal(seen.max, 300);
});

test('apple warnings appear in the file and on stdout', async () => {
  const p = tmp('w.json');
  const { code, out } = await run(['fetch', '--store', 'apple', '--app', '1', '--out', p],
    apple(async (_id, o) => { o.onWarning('page 2 failed: HTTP 503'); return [r({ id: 'a' })]; }));
  assert.equal(code, 0);
  assert.deepEqual(readOut(p).warnings, ['page 2 failed: HTTP 503']);
  assert.deepEqual(JSON.parse(out).warnings, ['page 2 failed: HTTP 503']);
});

test('kept is the array sizes after the cap, counts is everything fetched', async () => {
  const p = tmp('k.json');
  const many = Array.from({ length: 100 }, (_, i) => r({ id: String(i), rating: 5 }));
  const { out } = await run(['fetch', '--store', 'apple', '--app', '1', '--out', p], apple(async () => many));
  const kept = { total: 75, positive: 75, negative: 0, mixed: 0 };
  assert.equal(readOut(p).counts.total, 100);
  assert.deepEqual(readOut(p).kept, kept);
  assert.deepEqual(JSON.parse(out).kept, kept);
});

test('play warnings appear in the file and on stdout', async () => {
  const p = tmp('pw.json');
  const { code, out } = await run(['fetch', '--store', 'play', '--app', 'com.x', '--out', p],
    { play: { fetchPlayReviews: async (_id, o) => { o.onWarning('newest failed'); return [r({ id: 'a', store: 'play' })]; } } });
  assert.equal(code, 0);
  assert.deepEqual(readOut(p).warnings, ['newest failed']);
  assert.deepEqual(JSON.parse(out).warnings, ['newest failed']);
});

test('unicode survives the round trip', async () => {
  await run(['fetch', '--store', 'apple', '--app', '1', '--out', tmp('u.json')],
    apple(async () => [r({ id: 'a', rating: 1, text: 'تطبيق سيء 😡' })]));
  assert.equal(readOut(tmp('u.json')).negative[0].text, 'تطبيق سيء 😡');
});

test('empty Apple feed for a rated app adds a warning but still exits 0', async () => {
  const p = tmp('e.json');
  const { code, out } = await run(['fetch', '--store', 'apple', '--app', '1', '--out', p],
    { apple: { fetchAppleReviews: async () => [], lookupAppleRatingCount: async () => 1200 } });
  assert.equal(code, 0);
  const msg = 'Apple review feed returned no reviews although the app has 1200 ratings; the feed is intermittently empty, try again later';
  assert.deepEqual(readOut(p).warnings, [msg]);
  assert.deepEqual(JSON.parse(out).warnings, [msg]);
});

test('empty Apple feed with a rating count of 0 or unknown gets the general empty warning', async () => {
  for (const n of [0, null]) {
    const p = tmp(`e${n}.json`);
    await run(['fetch', '--store', 'apple', '--app', '1', '--out', p],
      { apple: { fetchAppleReviews: async () => [], lookupAppleRatingCount: async () => n } });
    assert.deepEqual(readOut(p).warnings,
      ['apple returned no reviews for 1; wrong id, wrong country, or the source could not be read']);
  }
});

for (const [store, app, method] of [['apple', '999999999999', 'fetchAppleReviews'], ['play', 'com.nonexistent.zzz.qqq', 'fetchPlayReviews']]) {
  test(`${store}: zero reviews with no other warning is reported`, async () => {
    const p = tmp(`none-${store}.json`);
    const { code, out } = await run(['fetch', '--store', store, '--app', app, '--out', p],
      { [store]: { [method]: async () => [] } });
    const msg = `${store} returned no reviews for ${app}; wrong id, wrong country, or the source could not be read`;
    assert.equal(code, 0);
    assert.deepEqual(readOut(p).warnings, [msg]);
    assert.deepEqual(JSON.parse(out).warnings, [msg]);
  });
}

test('zero reviews with a warning from the fetch adds no general warning', async () => {
  const p = tmp('nw.json');
  await run(['fetch', '--store', 'play', '--app', 'com.x', '--out', p],
    { play: { fetchPlayReviews: async (_id, o) => { o.onWarning('newest failed'); return []; } } });
  assert.deepEqual(readOut(p).warnings, ['newest failed']);
});

test('the play path never calls the Apple lookup', async () => {
  let lookups = 0;
  await run(['fetch', '--store', 'play', '--app', 'com.x', '--out', tmp('nl.json')], {
    apple: { lookupAppleRatingCount: async () => { lookups++; return 5; } },
    play: { fetchPlayReviews: async () => [], lookupAppleRatingCount: async () => { lookups++; return 5; } },
  });
  assert.equal(lookups, 0);
});

test('--country is lowercased for search and fetch', async () => {
  const p = tmp('gb.json');
  let seen;
  const code = (await run(['fetch', '--store', 'apple', '--app', '1', '--out', p, '--country', 'GB'],
    apple(async (_id, o) => { seen = o.country; return [r({ id: 'a' })]; }))).code;
  assert.equal(code, 0);
  assert.equal(seen, 'gb');
  assert.equal(readOut(p).country, 'gb');
  await run(['search', '--store', 'play', '--term', 'x', '--country', 'De'],
    { play: { searchPlay: async (_t, o) => { seen = o.country; return []; } } });
  assert.equal(seen, 'de');
});

test('--country that is not two letters exits 2', async () => {
  for (const bad of ['usa', 'u', 'u1', '', '../x']) {
    const res = await run(['fetch', '--store', 'apple', '--app', '1', '--out', tmp('cc.json'), '--country', bad],
      apple(async () => []));
    assert.equal(res.code, 2, bad);
    assert.match(res.err, /--country/);
  }
  assert.ok(!existsSync(tmp('cc.json')));
});

test('--country uk exits 2 and says to use gb', async () => {
  for (const bad of ['uk', 'UK']) {
    const res = await run(['search', '--store', 'apple', '--term', 'x', '--country', bad],
      { apple: { searchApple: async () => [] } });
    assert.equal(res.code, 2);
    assert.match(res.err, /use gb/);
  }
});
