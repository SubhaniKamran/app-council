import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePlayReview, searchPlay, fetchPlayReviews } from '../lib/play.mjs';

const raw = {id:'g1', userName:'Someone', score:2, title:null, text:'crashes', date:'2026-03-01T10:00:00.000Z', version:'4.2', thumbsUp:17};

test('normalises a play review', () => {
  assert.deepEqual(normalizePlayReview(raw), {id:'g1', store:'play', rating:2, title:'', text:'crashes', date:'2026-03-01T10:00:00.000Z', version:'4.2', helpful:17});
});
test('accepts Date objects, bad dates and missing fields', () => {
  assert.equal(normalizePlayReview({...raw, date:new Date('2026-03-01T10:00:00Z')}).date, '2026-03-01T10:00:00.000Z');
  assert.equal(normalizePlayReview({...raw, date:'nonsense'}).date, null);
  const x = normalizePlayReview({id:'g2', score:5});
  assert.deepEqual([x.text, x.version, x.helpful, x.date], ['', null, 0, null]);
});
test('truncates long text without splitting emoji', () => {
  const x = normalizePlayReview({...raw, text:'😀'.repeat(1600)});
  assert.equal([...x.text].length, 1500);
  assert.ok(!/[\ud800-\udbff]$/.test(x.text));
});
const SORT = {HELPFULNESS:2, NEWEST:1};
/** A gplay stand-in: `bySort[sort]` is a list of ids, or an Error to throw. */
function fakeReviews(bySort, asked = []) {
  return {sort: SORT, reviews: async (o) => {
    asked.push(o);
    const x = bySort[o.sort];
    if (x instanceof Error) throw x;
    return {data: x.map((id) => ({...raw, id}))};
  }};
}

test('fetch asks half by helpfulness and half by newest', async () => {
  const asked = [];
  const rs = await fetchPlayReviews('com.x', {max: 51, gplay: fakeReviews({2: ['a'], 1: ['b']}, asked)});
  assert.deepEqual(asked.map((o) => [o.sort, o.num]), [[2, 26], [1, 25]]);
  for (const o of asked) assert.deepEqual([o.appId, o.country, o.lang], ['com.x', 'us', 'en']);
  assert.deepEqual(rs.map((x) => x.id), ['a', 'b']);
  assert.ok(!('userName' in rs[0]));
});
test('fetch dedupes by id and caps at max', async () => {
  const gplay = fakeReviews({2: ['a', 'b'], 1: ['b', 'c', 'd']});
  assert.deepEqual((await fetchPlayReviews('com.x', {max: 3, gplay})).map((x) => x.id), ['a', 'b', 'c']);
});
test('max 1 makes no request for zero reviews', async () => {
  const asked = [];
  await fetchPlayReviews('com.x', {max: 1, gplay: fakeReviews({2: ['a']}, asked)});
  assert.equal(asked.length, 1);
});
test('one failed sort keeps the other and warns', async () => {
  for (const [bad, good, name] of [[1, 2, 'newest'], [2, 1, 'most helpful']]) {
    const warnings = [];
    const gplay = fakeReviews({[bad]: new Error('parse failed'), [good]: ['a']});
    const rs = await fetchPlayReviews('com.x', {gplay, onWarning: (m) => warnings.push(m)});
    assert.deepEqual(rs.map((x) => x.id), ['a']);
    assert.deepEqual(warnings, [`Google Play reviews (${name}): parse failed`]);
  }
});
test('both sorts failing throws and warns nothing', async () => {
  const warnings = [];
  const gplay = fakeReviews({2: new Error('parse failed'), 1: new Error('parse failed')});
  await assert.rejects(fetchPlayReviews('com.x', {gplay, onWarning: (m) => warnings.push(m)}), /parse failed/);
  assert.deepEqual(warnings, []);
});
test('search maps to AppHit', async () => {
  let asked; const gplay = {search: async o => { asked = o; return [{appId:'com.x', title:'X', developer:'Dev', score:4.4, url:'https://play.google.com/store/apps/details?id=com.x'}]; }};
  assert.deepEqual(await searchPlay('x', {gplay}), [{store:'play', appId:'com.x', name:'X', developer:'Dev', rating:4.4, ratingCount:null, url:'https://play.google.com/store/apps/details?id=com.x'}]);
  assert.deepEqual(asked, {term:'x', num:10, country:'us'});
});
