import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);

test('Cheerio CommonJS consumers can use the patched CSS parser', () => {
  const { load } = require('cheerio');
  const $ = load('<head><meta property="og:title" content="Demo"></head><body><ul><li class="skip">A</li><li data-id="b">B</li></ul></body>');
  assert.equal($('meta[property="og:title"]').attr('content'), 'Demo');
  assert.equal($('ul > li:not(.skip):nth-child(2)').text(), 'B');
  assert.equal($('li[data-id="b"]').length, 1);
});

test('patched protobuf preserves valid messages and rejects truncated fields', () => {
  const protobuf = require('protobufjs');
  const Message = protobuf.parse('syntax = "proto3"; message Demo { string text = 1; }').root.lookupType('Demo');
  const encoded = Message.encode({ text: 'synthetic message' }).finish();
  assert.equal(Message.decode(encoded).text, 'synthetic message');
  assert.throws(() => Message.decode(Uint8Array.from([10, 5, 65])));
});

test('the actual messaging SDK still imports after the dependency overrides', async () => {
  const sdk = await import('spectrum-ts');
  assert.ok(Object.keys(sdk).length > 0);
});
