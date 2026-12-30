const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { seal, open } = require('../src/vault.js');
const { puzzle, encodeGrid, solve, decodeGrid } = require('../src/codec.js');

const grids = sheets => sheets.map(s => s.grids);
const secret = crypto.randomBytes(32);
const sheets = grids(seal(secret, { k: 3, n: 5 }));
const pick = (...i) => i.map(j => sheets[j]);

test('32 bytes restore from any 3 of 5', () => {
  assert.strictEqual(sheets[0].length, 8);
  assert.deepStrictEqual(open(pick(4, 0, 2)), secret);
  assert.deepStrictEqual(open(sheets), secret);
});

test('4096 bytes restore from 3 of 5', () => {
  const big = crypto.randomBytes(4096), s = grids(seal(big));
  assert.deepStrictEqual(open([s[1], s[3], s[4]]), big);
});

test('compressible input and passphrase', () => {
  const text = Buffer.from('recovery-code '.repeat(20));
  assert(seal(text)[0].grids.length < 8);
  assert.deepStrictEqual(open(grids(seal(text)).slice(0, 3)), text);
  const locked = grids(seal(secret, { passphrase: 'correct horse' }));
  assert.strictEqual(locked[0].length, 14);
  assert.deepStrictEqual(open(locked.slice(0, 3), { passphrase: 'correct horse' }), secret);
  assert.throws(() => open(locked.slice(0, 3), { passphrase: 'wrong' }), /wrong passphrase/);
  assert.throws(() => open(locked.slice(0, 3)), /passphrase/);
});

test('size and option limits', () => {
  assert.throws(() => seal(Buffer.alloc(0)), /1 to 4096/);
  assert.throws(() => seal(Buffer.alloc(4097)), /1 to 4096/);
  assert.throws(() => seal(secret, { k: 1 }), /2 <= K/);
  assert.throws(() => seal(secret, { passphrase: '' }), /passphrase is empty/);
});

test('a mistyped clue names sheet and grid', () => {
  const bad = structuredClone(pick(0, 1, 2));
  const g = bad[1][2], i = g.findIndex(d => d);
  g[i] = g[i] % 9 + 1;
  assert.throws(() => open(bad), /sheet 2, grid 3/);
});

test('a valid puzzle in the wrong place is caught by the checksum', () => {
  const swapped = structuredClone(pick(0, 1, 2));
  [swapped[1][2], swapped[1][3]] = [swapped[1][3], swapped[1][2]];
  assert.throws(() => open(swapped), /sheet 2, grid 3: checksum/);
});

test('wrong sheets are refused', () => {
  assert.throws(() => open([sheets[0], sheets[1], grids(seal(secret))[2]]), /different backups/);
  assert.throws(() => open(pick(0, 1)), /need 1 more/);
  assert.throws(() => open(pick(0, 1, 1)), /need 1 more/);
  assert.throws(() => open([]), /no sheets/);
  assert.throws(() => open([sheets[0], sheets[1], sheets[2].slice(0, -1)]), /sheet 3: has 7 grids, expected 8/);
  assert.throws(() => open([sheets[0].slice(0, 1)]), /sheet 1: has 1 grids/);
});

// a tampered sheet that passes every grid checksum must still never yield wrong bytes
test('forged share is caught by the hash', () => {
  const forged = structuredClone(pick(0, 1, 2));
  const data = Buffer.from(decodeGrid(solve(forged[0][2]))).subarray(0, 6);
  data[0] ^= 1;
  let c = 0;
  for (const b of [2, ...data]) { c ^= b; for (let i = 0; i < 8; i++) c = c & 128 ? (c << 1 ^ 7) & 255 : c << 1 & 255; }
  forged[0][2] = puzzle(encodeGrid(Buffer.from([...data, c])));
  assert.throws(() => open(forged), /damaged/);
});
