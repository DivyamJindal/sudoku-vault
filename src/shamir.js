// Shamir secret sharing over GF(256), reduction polynomial 0x11B (as in AES).
const crypto = require('crypto');

// log/antilog tables, generator 3
const EXP = [], LOG = [];
for (let i = 0, v = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = v;
  LOG[v] = i;
  v ^= (v << 1) ^ (v & 128 ? 0x11b : 0);
}
const mul = (a, b) => a && b ? EXP[LOG[a] + LOG[b]] : 0;
const div = (a, b) => a ? EXP[LOG[a] + 255 - LOG[b]] : 0;

// each byte is the constant term of its own random polynomial of degree k-1
function split(secret, k, n) {
  if (!Number.isInteger(k) || !Number.isInteger(n) || k < 2 || k > n || n > 255) throw Error('need 2 <= K <= N <= 255');
  const coeffs = crypto.randomBytes(secret.length * (k - 1));
  return Array.from({ length: n }, (_, s) => {
    const x = s + 1;
    const y = Buffer.from(secret.map((byte, i) => {
      let acc = 0;
      for (let c = k - 2; c >= 0; c--) acc = mul(acc, x) ^ coeffs[i * (k - 1) + c];
      return mul(acc, x) ^ byte;
    }));
    return { x, y };
  });
}

// Lagrange interpolation at x = 0. With fewer than K shares the result is meaningless.
function combine(shares) {
  if (shares.length < 2) throw Error('need at least 2 shares');
  const xs = shares.map(s => s.x);
  if (xs.some(x => !Number.isInteger(x) || x < 1 || x > 255)) throw Error('bad share number');
  if (new Set(xs).size !== xs.length) throw Error('duplicate share');
  if (shares.some(s => s.y.length !== shares[0].y.length)) throw Error('shares differ in length');
  const weights = xs.map(x => xs.reduce((w, o) => o === x ? w : mul(w, div(o, o ^ x)), 1));
  return Buffer.from(shares[0].y.map((_, i) => shares.reduce((acc, s, j) => acc ^ mul(s.y[i], weights[j]), 0)));
}

module.exports = { split, combine };
