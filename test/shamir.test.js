const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { split, combine } = require('../src/shamir.js');

test('any 3 of 5 restore, 2 do not', () => {
  const secret = crypto.randomBytes(100), s = split(secret, 3, 5);
  for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) {
    assert(!combine([s[a], s[b]]).equals(secret));
    for (let c = b + 1; c < 5; c++) assert.deepStrictEqual(combine([s[c], s[a], s[b]]), secret);
  }
  assert.deepStrictEqual(combine(split(secret, 255, 255)), secret);
});

// shares 1 and 2 of the line y = 0x53 + 0xCA*x in GF(256) mod 0x11B
test('known answer', () => {
  assert.deepStrictEqual(combine([{ x: 1, y: Buffer.from([0x99]) }, { x: 2, y: Buffer.from([0xdc]) }]), Buffer.from([0x53]));
});

test('rejects bad input', () => {
  const s = split(Buffer.from('x'), 2, 3);
  assert.throws(() => combine([s[0], s[0]]), /duplicate/);
  assert.throws(() => combine([]), /shares/);
  assert.throws(() => combine([s[0], { x: 0, y: s[1].y }]), /share number/);
  assert.throws(() => combine([s[0], { x: 2, y: Buffer.alloc(2) }]), /length/);
  for (const [k, n] of [[1, 3], [4, 3], [2, 256], [2.5, 3], [NaN, 3]]) assert.throws(() => split(Buffer.from('x'), k, n), /2 <= K <= N <= 255/);
});
