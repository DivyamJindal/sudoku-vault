// secret -> compress -> (encrypt) -> Shamir split -> 6 bytes + CRC per grid
const crypto = require('crypto');
const zlib = require('zlib');
const { encodeGrid, decodeGrid, puzzle, solve } = require('./codec.js');
const { split, combine } = require('./shamir.js');

const VERSION = 1, MAX = 4096, DEFLATED = 1, ENCRYPTED = 2;

// CRC-8, polynomial 0x07
function crc8(bytes) {
  let c = 0;
  for (const b of bytes) {
    c ^= b;
    for (let i = 0; i < 8; i++) c = c & 128 ? (c << 1 ^ 7) & 255 : c << 1 & 255;
  }
  return c;
}
const checksum = (index, data) => crc8([index & 255, ...data]);
const hash = body => crypto.createHash('sha256').update(body).digest().subarray(0, 8);
// AES-256 key (32 bytes) and GCM nonce (12 bytes); the random salt makes both fresh per backup
const kdf = (pass, salt) => crypto.scryptSync(pass.normalize('NFC'), salt, 44, { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 });

function seal(data, { k = 3, n = 5, passphrase } = {}) {
  if (data.length < 1 || data.length > MAX) throw Error(`input must be 1 to ${MAX} bytes, got ${data.length}`);
  if (passphrase === '') throw Error('passphrase is empty');
  const small = zlib.deflateRawSync(data, { level: 9 });
  let flags = small.length < data.length ? DEFLATED : 0;
  const body = flags ? small : Buffer.from(data);
  let secret = Buffer.concat([body, hash(body)]);
  if (passphrase !== undefined) {
    const salt = crypto.randomBytes(16), km = kdf(passphrase, salt);
    const cipher = crypto.createCipheriv('aes-256-gcm', km.subarray(0, 32), km.subarray(32));
    secret = Buffer.concat([salt, cipher.update(secret), cipher.final(), cipher.getAuthTag()]);
    flags |= ENCRYPTED;
  }
  const setId = crypto.randomBytes(2);
  return split(secret, k, n).map(({ x, y }) => {
    const bytes = Buffer.alloc(6 + Math.ceil((2 + y.length) / 6) * 6);
    bytes.set([VERSION, ...setId, k, x, flags]);
    bytes.writeUInt16BE(y.length, 6);
    bytes.set(y, 8);
    const grids = Array.from({ length: bytes.length / 6 }, (_, i) => {
      const chunk = bytes.subarray(6 * i, 6 * i + 6);
      return puzzle(encodeGrid(Buffer.from([...chunk, checksum(i, chunk)])));
    });
    return { setId: setId.toString('hex'), x, k, passphrase: passphrase !== undefined, grids };
  });
}

// one typed sheet (array of puzzles) -> its header fields and share
function readSheet(grids, s) {
  const bytes = Buffer.concat(grids.map((p, i) => {
    try {
      const b = decodeGrid(solve(p));
      if (checksum(i, b.subarray(0, 6)) !== b[6]) throw Error('checksum does not match (grid mistyped or out of order)');
      return b.subarray(0, 6);
    } catch (e) {
      throw Error(`sheet ${s}, grid ${i + 1}: ${e.message}`);
    }
  }));
  const length = bytes.length >= 12 ? bytes.readUInt16BE(6) : 0;
  const expected = 1 + Math.max(1, Math.ceil((2 + length) / 6));
  if (grids.length !== expected) throw Error(`sheet ${s}: has ${grids.length} grids, expected ${length ? expected : 'at least 2'}`);
  const [version, id1, id2, k, x, flags] = bytes;
  if (version !== VERSION) throw Error(`sheet ${s}: unsupported format version ${version}`);
  return { backup: [id1, id2, k, flags, length].join(), k, x, flags, y: bytes.subarray(8, 8 + length) };
}

function open(sheets, { passphrase } = {}) {
  if (!sheets.length) throw Error('no sheets given');
  const read = sheets.map((g, i) => readSheet(g, i + 1));
  const { k, flags } = read[0], shares = new Map();
  read.forEach((r, i) => {
    if (r.backup !== read[0].backup) throw Error(`sheet ${i + 1} and sheet 1 come from different backups`);
    if (shares.has(r.x) && !shares.get(r.x).y.equals(r.y)) throw Error(`sheet ${i + 1} repeats another sheet's number with different contents: different backups or a damaged sheet`);
    shares.set(r.x, r);
  });
  if (shares.size < k) throw Error(`have ${shares.size} of the ${k} sheets required: need ${k - shares.size} more`);

  let secret = combine([...shares.values()].slice(0, k));
  if (flags & ENCRYPTED) {
    if (!passphrase) throw Error('this backup needs its passphrase (--passphrase)');
    try {
      const km = kdf(passphrase, secret.subarray(0, 16));
      const decipher = crypto.createDecipheriv('aes-256-gcm', km.subarray(0, 32), km.subarray(32), { authTagLength: 16 });
      decipher.setAuthTag(secret.subarray(-16));
      secret = Buffer.concat([decipher.update(secret.subarray(16, -16)), decipher.final()]);
    } catch {
      throw Error('wrong passphrase (or a damaged sheet)');
    }
  }
  const body = secret.subarray(0, -8);
  if (!hash(body).equals(secret.subarray(-8))) throw Error('restored data fails its hash: a sheet is damaged');
  return flags & DEFLATED ? zlib.inflateRawSync(body, { maxOutputLength: MAX }) : Buffer.from(body);
}

module.exports = { seal, open };
