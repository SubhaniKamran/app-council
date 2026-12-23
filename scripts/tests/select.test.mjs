import test from 'node:test';
import assert from 'node:assert/strict';
import { selectTop, dedupe, truncate } from '../lib/select.mjs';
import { r } from './helpers.mjs';

test('buckets by rating', () => {
  const s = selectTop([r({id:'a',rating:5}), r({id:'b',rating:1}), r({id:'c',rating:3}), r({id:'d',rating:4}), r({id:'e',rating:2})]);
  assert.deepEqual(s.counts, {total:5, positive:2, negative:2, mixed:1});
});
test('ranks by helpful then newest', () => {
  const s = selectTop([r({id:'old',rating:1,helpful:2,date:'2025-01-01T00:00:00Z'}),
                       r({id:'top',rating:1,helpful:9}),
                       r({id:'new',rating:1,helpful:2,date:'2026-01-01T00:00:00Z'})]);
  assert.deepEqual(s.negative.map(x => x.id), ['top','new','old']);
});
test('null dates sort last among equal helpful', () => {
  const s = selectTop([r({id:'nodate',rating:1}), r({id:'dated',rating:1,date:'2025-01-01T00:00:00Z'})]);
  assert.deepEqual(s.negative.map(x => x.id), ['dated','nodate']);
});
test('caps buckets', () => {
  const many = Array.from({length:100}, (_, i) => r({id:String(i), rating:5}));
  assert.equal(selectTop(many).positive.length, 75);
  assert.equal(selectTop(many, {perBucket:10}).positive.length, 10);
  assert.equal(selectTop(many).counts.positive, 100); // counts are pre-cap
});
test('mixed capped at 30', () => {
  const many = Array.from({length:50}, (_, i) => r({id:String(i), rating:3}));
  assert.equal(selectTop(many).mixed.length, 30);
});
test('dedupe keeps first by store+id', () => {
  assert.equal(dedupe([r({id:'a'}), r({id:'a'}), r({id:'a',store:'play'})]).length, 2);
});
test('empty input', () => {
  assert.deepEqual(selectTop([]), {counts:{total:0,positive:0,negative:0,mixed:0}, positive:[], negative:[], mixed:[]});
});
test('truncate is character safe', () => {
  const t = truncate('😀'.repeat(2000));
  assert.equal([...t].length, 1500);
  assert.ok(!t.includes('�'));
  assert.equal(truncate('short'), 'short');
});
