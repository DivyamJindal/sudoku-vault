// Sudoku <-> 7 bytes. A classic script in the browser, a module in Node.
// The bytes (with a leading 1) form one number; walking the 81 cells, each cell takes
// the (number mod choices)th digit that still lets the grid be finished.
const ROW = [], COL = [], BOX = [], BITS = [];
for (let i = 0; i < 81; i++) {
  ROW[i] = i / 9 | 0;
  COL[i] = 9 + i % 9;
  BOX[i] = 18 + (i / 27 | 0) * 3 + (i % 9 / 3 | 0);
}
for (let m = 0; m < 512; m++) BITS[m] = m ? BITS[m >> 1] + (m & 1) : 0;
const peers = ROW.map((_, i) => [...ROW.keys()].filter(j => j !== i && (ROW[j] === ROW[i] || COL[j] === COL[i] || BOX[j] === BOX[i])));

const flip = (used, i, bit) => { used[ROW[i]] ^= bit; used[COL[i]] ^= bit; used[BOX[i]] ^= bit; };
const candidates = (used, i) => 511 & ~(used[ROW[i]] | used[COL[i]] | used[BOX[i]]);

// validated copy of a grid (0 = blank) plus its row/column/box digit masks
function load(cells) {
  if (cells.length !== 81) throw Error('a grid needs 81 cells of 0-9');
  const g = Array.from(cells), used = Array(27).fill(0);
  g.forEach((d, i) => {
    if (!Number.isInteger(d) || d < 0 || d > 9) throw Error('a grid needs 81 cells of 0-9');
    if (!d) return;
    const bit = 1 << d - 1;
    if (!(candidates(used, i) & bit)) throw Error(`no solution: ${d} repeats in a row, column or box`);
    flip(used, i, bit);
  });
  return { g, used };
}

// number of solutions up to `limit`, branching on the most constrained cell
function search(g, used, limit, found) {
  let best = -1, free = 0, n = 10;
  for (let i = 0; i < 81; i++) {
    if (g[i]) continue;
    const f = candidates(used, i);
    if (BITS[f] < n) { best = i; free = f; n = BITS[f]; if (n < 2) break; }
  }
  if (best < 0) { if (found) found.push(g.slice()); return 1; }
  let total = 0;
  while (free && total < limit) {
    const bit = free & -free;
    free ^= bit;
    g[best] = 32 - Math.clz32(bit);
    flip(used, best, bit);
    total += search(g, used, limit - total, found);
    flip(used, best, bit);
    g[best] = 0;
  }
  return total;
}

// digits that can go in empty cell i and still allow the grid to be finished
function completable({ g, used }, i) {
  const out = [];
  for (let free = candidates(used, i); free; free &= free - 1) {
    const bit = free & -free;
    g[i] = 32 - Math.clz32(bit);
    flip(used, i, bit);
    if (search(g, used, 1)) out.push(g[i]);
    flip(used, i, bit);
    g[i] = 0;
  }
  return out;
}
const options = (grid, i) => completable(load(grid), i);

function encodeGrid(bytes) {
  if (bytes.length !== 7) throw Error('a grid holds exactly 7 bytes');
  let x = 1n;
  for (const b of bytes) x = x * 256n + BigInt(b);
  const s = load(Array(81).fill(0));
  for (let i = 0; i < 81; i++) {
    const o = completable(s, i), n = BigInt(o.length);
    s.g[i] = o[Number(x % n)];
    flip(s.used, i, 1 << s.g[i] - 1);
    x /= n;
  }
  if (x) throw Error('these bytes do not fit in one grid');
  return s.g;
}

function decodeGrid(full) {
  load(full);
  if (full.includes(0)) throw Error('grid is incomplete');
  const s = load(Array(81).fill(0));
  let x = 0n, m = 1n;
  for (let i = 0; i < 81; i++) {
    const o = completable(s, i);
    x += BigInt(o.indexOf(full[i])) * m;
    m *= BigInt(o.length);
    s.g[i] = full[i];
    flip(s.used, i, 1 << full[i] - 1);
  }
  if (x >> 56n !== 1n) throw Error('this grid does not hold vault data');
  return Uint8Array.from({ length: 7 }, (_, j) => Number(x >> BigInt(48 - 8 * j) & 255n));
}

// erase clues for as long as only one solution remains
function puzzle(full) {
  const p = Array.from(full);
  for (let t = 0; t < 81; t++) {
    const i = t * 37 % 81, d = p[i];
    p[i] = 0;
    const s = load(p);
    if (search(s.g, s.used, 2) > 1) p[i] = d;
  }
  return p;
}

function solve(p) {
  const s = load(p), found = [];
  const n = search(s.g, s.used, 2, found);
  if (n !== 1) throw Error(n ? 'more than one solution (a clue is missing)' : 'no solution (a clue is wrong)');
  return found[0];
}

if (typeof module !== 'undefined') module.exports = { encodeGrid, decodeGrid, puzzle, solve, options, peers };
