import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanName } from '../src/net/protocol.ts';
import { codeFromPath, createCode, openRoom } from '../src/net/room.ts';

test('an invite path gives back its code, and nothing else does', () => {
  const code = createCode();
  for (const path of [`/j/${code}`, `/j/${code}/`, `j/${code}`]) assert.equal(codeFromPath(path), code);
  for (const path of ['/', '/j/', '/j/short', '/files/src/App.tsx', `/j/${code}x`]) assert.equal(codeFromPath(path), null);
});

test('only the same room can read a sealed message', async () => {
  const code = createCode();
  const [a, b, other] = await Promise.all([openRoom(code), openRoom(code), openRoom(createCode())]);
  const text = await a.seal({ hello: 'you' });
  assert.deepEqual(await b.unseal(text), { hello: 'you' });
  assert.equal(await other.unseal(text), null);
  assert.equal(await b.unseal('junk'), null);
  assert.ok(!a.topic.includes(code));
});

test('names from the network are cleaned', () => {
  assert.equal(cleanName('  a\u0000b  '), 'ab');
  assert.equal(cleanName({}), 'Player');
});
