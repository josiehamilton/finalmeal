import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseModCommand, USAGE } from './moderation.mjs';

test('flag and whois strip the @', () => {
  assert.deepEqual(parseModCommand(['flag', '@samokafor']), {
    command: 'flag',
    args: ['samokafor'],
  });
  assert.deepEqual(parseModCommand(['whois', '@samokafor']), {
    command: 'whois',
    args: ['samokafor'],
  });
});

test('flag keeps the note as one argument', () => {
  assert.deepEqual(parseModCommand(['flag', '@samokafor', 'fake', 'picks']), {
    command: 'flag',
    args: ['samokafor', 'fake picks'],
  });
});

test('resolve needs a valid status', () => {
  assert.ok('error' in parseModCommand(['resolve', 'x', 'maybe']));
  assert.deepEqual(parseModCommand(['resolve', 'x', 'actioned']), {
    command: 'resolve',
    args: ['x', 'actioned'],
  });
});

test('reports defaults to open and checks the status', () => {
  assert.deepEqual(parseModCommand(['reports']), { command: 'reports', args: ['open'] });
  assert.deepEqual(parseModCommand(['reports', 'dismissed']), {
    command: 'reports',
    args: ['dismissed'],
  });
  assert.ok('error' in parseModCommand(['reports', 'nope']));
});

test('list-off, unflag and trust-refresh', () => {
  assert.deepEqual(parseModCommand(['list-off', 'josies-sushi']), {
    command: 'list-off',
    args: ['josies-sushi'],
  });
  assert.deepEqual(parseModCommand(['unflag', '@a']), { command: 'unflag', args: ['a'] });
  assert.deepEqual(parseModCommand(['trust-refresh']), { command: 'trust-refresh', args: [] });
});

test('no command gives the usage text', () => {
  assert.deepEqual(parseModCommand([]), { error: USAGE });
  assert.ok('error' in parseModCommand(['bogus']));
  assert.ok('error' in parseModCommand(['flag']));
});
