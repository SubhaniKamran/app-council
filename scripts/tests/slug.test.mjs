import test from 'node:test';
import assert from 'node:assert/strict';
import { slugify } from '../lib/slug.mjs';

test('slug is path safe', () => {
  assert.equal(slugify('My App: Idea? *v2*'), 'my-app-idea-v2');
  assert.equal(slugify('  Ünïcode — app  '), 'unicode-app');
  assert.equal(slugify('???'), 'untitled');
  assert.ok(slugify('x'.repeat(200)).length <= 60);
});

test('slug has only a-z, 0-9, - for forbidden path characters', () => {
  assert.match(slugify('a:b?c*d"e<f>g|h'), /^[a-z0-9-]+$/);
});
