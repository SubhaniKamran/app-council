import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAppleFeed, searchApple, fetchAppleReviews, lookupAppleRatingCount } from '../lib/apple.mjs';
import { load, fake, fakeFeed } from './helpers.mjs';

test('parses a feed page', () => {
  const rs = parseAppleFeed(load('apple-feed-page.json'));
  assert.equal(rs.length, 3);
  for (const x of rs) {
    assert.equal(x.store, 'apple');
    assert.ok(x.rating >= 1 && x.rating <= 5);
    assert.equal(typeof x.helpful, 'number');
    assert.ok(!('author' in x));
  }
});
test('single entry object', () => assert.equal(parseAppleFeed(load('apple-feed-single.json')).length, 1));
test('no entry key', () => assert.deepEqual(parseAppleFeed(load('apple-feed-empty.json')), []));
test('skips entries without a rating', () => {
  const j = load('apple-feed-page.json'); delete j.feed.entry[0]['im:rating'];
  assert.equal(parseAppleFeed(j).length, 2);
});
test('skips entries without an id', () => {
  const j = load('apple-feed-page.json'); delete j.feed.entry[0].id; j.feed.entry[1].id.label = '';
  assert.equal(parseAppleFeed(j).length, 1);
});
test('maps fields and cuts long text', () => {
  const j = load('apple-feed-page.json');
  j.feed.entry[0].content.label = 'x'.repeat(2000);
  const [first] = parseAppleFeed(j);
  assert.equal([...first.text].length, 1500);
  assert.equal(typeof first.id, 'string');
  assert.ok(!Number.isNaN(Date.parse(first.date)));
});
test('search maps to AppHit', async () => {
  const hits = await searchApple('notes', {fetchImpl: fake({'/search': load('apple-search.json')})});
  assert.deepEqual(Object.keys(hits[0]).sort(), ['appId','developer','name','rating','ratingCount','store','url']);
  assert.equal(typeof hits[0].appId, 'string');
});
test('pages both sort orders, dedupes, stops on empty page', async () => {
  const calls = [];
  const f = fakeFeed({pagesWithData: 2, calls});            // page 3 returns the empty fixture
  const rs = await fetchAppleReviews('123', {fetchImpl: f});
  assert.equal(rs.length, 3);                                 // same 3 ids on every page → deduped
  assert.ok(calls.some(u => u.includes('sortby=mosthelpful')) && calls.some(u => u.includes('sortby=mostrecent')));
  assert.ok(!calls.some(u => u.includes('page=4')));
});
test('respects max', async () => {
  const rs = await fetchAppleReviews('123', {max: 2, fetchImpl: fakeFeed({pagesWithData: 1})});
  assert.equal(rs.length, 2);
});
test('zero reviews resolves to []', async () => {
  assert.deepEqual(await fetchAppleReviews('123', {retryDelayMs: 0, fetchImpl: fakeFeed({pagesWithData: 0})}), []);
});
test('first page failing in both sorts throws', async () => {
  await assert.rejects(fetchAppleReviews('123', {fetchImpl: async () => ({ok:false, status:503})}), /503/);
});
test('a fetch that throws reports nothing through onWarning', async () => {
  const warnings = [];
  await assert.rejects(fetchAppleReviews('123', {fetchImpl: async () => ({ok:false, status:503}), onWarning: (m) => warnings.push(m)}), /503/);
  assert.deepEqual(warnings, []);
});
test('later page failing keeps what was gathered', async () => {
  const rs = await fetchAppleReviews('123', {fetchImpl: fakeFeed({pagesWithData: 1, failFromPage: 2})});
  assert.equal(rs.length, 3);
});
test('later page failure warns once and still returns the gathered reviews', async () => {
  const inner = fakeFeed({pagesWithData: 1});
  const f = (u) => String(u).includes('sortby=mostrecent') && String(u).includes('page=2')
    ? Promise.resolve({ok: false, status: 503}) : inner(u);
  const warnings = [];
  const rs = await fetchAppleReviews('123', {fetchImpl: f, onWarning: (m) => warnings.push(m)});
  assert.equal(rs.length, 3);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /mostrecent/);
  assert.match(warnings[0], /page 2/);
  assert.match(warnings[0], /503/);
});
test('empty page 1 is retried and succeeds on the 2nd attempt', async () => {
  const calls = [];
  const rs = await fetchAppleReviews('123', {retryDelayMs: 0, fetchImpl: fakeFeed({pagesWithData: 1, emptyPage1Calls: 1, calls})});
  assert.equal(rs.length, 3);
  assert.equal(calls.filter(u => u.includes('sortby=mosthelpful') && u.includes('page=1')).length, 2);
});
test('three empty attempts return [] with exactly 3 page-1 requests per sort', async () => {
  const calls = [];
  const rs = await fetchAppleReviews('123', {retryDelayMs: 0, fetchImpl: fakeFeed({pagesWithData: 0, calls})});
  assert.deepEqual(rs, []);
  for (const sort of ['mosthelpful', 'mostrecent']) {
    assert.equal(calls.filter(u => u.includes(`sortby=${sort}`) && u.includes('page=1')).length, 3);
  }
});
test('lookup maps the rating count and returns null on failure', async () => {
  assert.equal(await lookupAppleRatingCount('1', {fetchImpl: fake({'/lookup': {results: [{userRatingCount: 1200}]}})}), 1200);
  assert.equal(await lookupAppleRatingCount('1', {fetchImpl: fake({'/lookup': {results: []}})}), null);
  assert.equal(await lookupAppleRatingCount('1', {fetchImpl: async () => ({ok: false, status: 500})}), null);
  assert.equal(await lookupAppleRatingCount('1', {fetchImpl: async () => { throw new Error('net'); }}), null);
});

/** 50 unique reviews per page; `pages[sort]` says how many pages that sort has. */
function fullFeed(pages, calls = []) {
  return async (url) => {
    calls.push(String(url));
    const [, page, sort] = /page=(\d+)\/.*sortby=(\w+)/.exec(url);
    const entry = Number(page) > pages[sort] ? [] : Array.from({length: 50}, (_, i) => (
      {id: {label: `${sort}-${page}-${i}`}, 'im:rating': {label: '4'}}));
    return {ok: true, status: 200, json: async () => ({feed: {entry}})};
  };
}
const bySort = (rs, sort) => rs.filter((x) => x.id.startsWith(`${sort}-`)).length;

test('both sorts are requested and share the quota when each has full pages', async () => {
  const calls = [];
  const rs = await fetchAppleReviews('123', {fetchImpl: fullFeed({mosthelpful: 10, mostrecent: 10}, calls)});
  assert.equal(rs.length, 300);
  assert.deepEqual([bySort(rs, 'mosthelpful'), bySort(rs, 'mostrecent')], [150, 150]);
  assert.equal(calls.filter((u) => u.includes('sortby=mostrecent')).length, 3);
});
test('an odd max gives the extra review to most helpful', async () => {
  const rs = await fetchAppleReviews('123', {max: 51, fetchImpl: fullFeed({mosthelpful: 10, mostrecent: 10})});
  assert.deepEqual([bySort(rs, 'mosthelpful'), bySort(rs, 'mostrecent')], [26, 25]);
});
test('most recent fills the shortfall of most helpful up to max', async () => {
  const rs = await fetchAppleReviews('123', {fetchImpl: fullFeed({mosthelpful: 1, mostrecent: 10})});
  assert.equal(rs.length, 300);
  assert.deepEqual([bySort(rs, 'mosthelpful'), bySort(rs, 'mostrecent')], [50, 250]);
});
test('a sort whose page 1 stays empty while the other has reviews warns', async () => {
  for (const [empty, full] of [['mosthelpful', 'mostrecent'], ['mostrecent', 'mosthelpful']]) {
    const warnings = [];
    const rs = await fetchAppleReviews('123', {retryDelayMs: 0, onWarning: (m) => warnings.push(m),
      fetchImpl: fullFeed({[empty]: 0, [full]: 1})});
    assert.equal(rs.length, 50);
    assert.deepEqual(warnings,
      [`App Store reviews (${empty}, page 1): still empty after retries although the other sort returned reviews`]);
  }
});
test('two empty sorts add no empty-page warning', async () => {
  const warnings = [];
  await fetchAppleReviews('123', {retryDelayMs: 0, onWarning: (m) => warnings.push(m), fetchImpl: fullFeed({mosthelpful: 0, mostrecent: 0})});
  assert.deepEqual(warnings, []);
});
