const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { encodeGrid, decodeGrid, puzzle, solve } = require('../src/codec.js');

const roundTrip = b => assert.deepStrictEqual(Buffer.from(decodeGrid(solve(puzzle(encodeGrid(b))))), b);

test('round trips, fast', () => {
  const inputs = [Buffer.alloc(7), Buffer.alloc(7, 255), ...Array.from({ length: 500 }, () => crypto.randomBytes(7))];
  const start = performance.now();
  inputs.forEach(roundTrip);
  const ms = (performance.now() - start) / inputs.length;
  console.log(`${ms.toFixed(2)} ms per grid (encode + puzzle + solve + decode)`);
  assert(ms < 500, `${ms} ms per grid`); // loose on purpose: shared CI runners are slow
});

// computed with the original unoptimised codec, so the format never drifts
test('pinned format', () => {
  const full = encodeGrid(Buffer.from('Sudoku!'));
  assert.strictEqual(full.join(''), '485719236172463859639285741947628513523194678816357492251946387364871925798532164');
  assert.strictEqual(puzzle(full).map(d => d || '.').join(''), '.8.7.9.3..7...3..9...2....1.4....5.3........8..6.5.4..2.1.4....3........7..5...6.');
});

test('rejects bad input', () => {
  const empty = Array(81).fill(0);
  assert.throws(() => solve(empty), /more than one solution/);
  assert.throws(() => solve(Object.assign([...empty], { 0: 5, 1: 5 })), /repeats/);
  // no conflicting givens, but cell 0 has no candidate left
  assert.throws(() => solve(Object.assign([...empty], { 1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 7, 7: 8, 8: 9, 9: 1 })), /no solution/);
  assert.throws(() => solve([1, 2, 3]), /81/);
  assert.throws(() => solve(Object.assign([...empty], { 0: 10 })), /81/);
  assert.throws(() => decodeGrid(empty), /incomplete/);
  assert.throws(() => encodeGrid(Buffer.alloc(8)), /7 bytes/);
});
