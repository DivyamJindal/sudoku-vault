# Sudoku Vault

Back up a small secret (a 2FA seed, recovery codes, a key) on paper, as sudoku puzzles.
By default you get 5 sheets and **any 3 of them** restore the secret.

[Web page](https://divyamjindal.github.io/sudoku-vault/) · [How a message fits in a sudoku](https://divyamjindal.github.io/sudoku-vault/explain.html) · [Secret note puzzles](https://divyamjindal.github.io/sudoku-vault/note.html)

> **Unaudited code.** Nobody independent has reviewed it. Do not make these sheets the only copy of something you cannot afford to lose.

## Why

A 2FA seed written on one piece of paper is lost if that paper is lost, and stolen if someone reads it.
Splitting it fixes both: put the sheets in different places, lose any two, and still restore.

- **Fewer than 3 sheets reveal nothing about the content.** This is [Shamir secret sharing](https://en.wikipedia.org/wiki/Shamir%27s_secret_sharing): the guarantee does not depend on how fast the attacker's computer is.
- **Optional passphrase** (AES-256-GCM, key from scrypt). There is no public-key cryptography anywhere in it.
- **Offline.** Node 20 or newer, no npm dependencies, no accounts, no camera. You restore by typing.
- **Verified.** Each backup is restored in memory before any file is written.
- **Typos are located.** A wrong clue is reported by file and grid number.

It is not the shortest way to type a secret back in (see [How much typing](#how-much-typing-is-a-restore)).
If that matters most to you, look at `ssss` or SLIP-39.

## Quick start

```sh
git clone https://github.com/DivyamJindal/sudoku-vault
cd sudoku-vault
npm install -g .          # optional: gives you the `sudoku-vault` command
```

Back up a 2FA seed (the text your service shows under "can't scan the QR code?").
`JBSWY3DPEHPK3PXP` below is a well-known example value, not a real seed.

```console
$ printf '%s' 'JBSWY3DPEHPK3PXP' > seed.txt
$ node cli.js backup seed.txt -o sheets
Verified and wrote 5 sheets (6 grids each) to sheets. Any 3 restore.
$ ls sheets
sheet-1-of-5.html
sheet-2-of-5.html
sheet-3-of-5.html
sheet-4-of-5.html
sheet-5-of-5.html
```

Open each file in a browser and print it (or save as PDF), then delete `seed.txt` and `sheets/`.
Store the sheets in different places.

To restore, take any 3 sheets and type each into its own text file: one line per grid, in number order,
81 characters reading row by row, `.` or `0` for a blank. Spaces are ignored. The first two lines of one such file:

```
.....6.7....1..5...7.98.1.4.4....8.2..1.4...5..9.7.3..1...3....3.8....2.4....2...
.1...6.4....3.5..2.6......1.4..2.3.6.......9...8.4.1....1.8....8.5......9..2...6.
```

```console
$ node cli.js restore a.txt b.txt -o out.txt
error: have 2 of the 3 sheets required: need 1 more
$ node cli.js restore a.txt b.txt c.txt -o out.txt
Restored 16 bytes to out.txt
$ cat out.txt
JBSWY3DPEHPK3PXP
```

Neither command overwrites an existing file.

### Options

```
sudoku-vault backup <file> -o <dir> [-k 3] [-n 5] [--passphrase]
sudoku-vault restore <sheet.txt...> -o <file> [--passphrase]
```

`-k` is how many sheets restore, `-n` how many are made (`2 <= k <= n <= 255`).
`--passphrase` prompts without echo; it is never taken as an argument. If you use it, you need it again to restore, and there is no recovery if you forget it.

## How much typing is a restore?

A lot. Every grid is one 81-character line, about 24 of them digits and the rest dots.
With the default 3-of-5 and incompressible input:

| Secret | Grids per sheet | A4 pages per sheet | Characters typed (3 sheets) |
|---|---|---|---|
| 16 bytes | 6 | 1 | 1,458 |
| 32 bytes | 8 | 2 | 1,944 |
| 64 bytes | 14 | 3 | 3,402 |
| 32 bytes + passphrase | 14 | 3 | 3,402 |
| 4096 bytes (maximum) | 686 | 115 | 166,698 |

In practice this is for secrets of tens of bytes. The 4096-byte limit works, but nobody wants to type it.

## Speed

On an Apple M3 with Node 22: about 10 to 13 ms to encode, erase, solve and decode one grid.
Backing up 32 bytes is quick; backing up 4096 random bytes takes about 36 seconds.

## Limits

- The computer that creates or restores a backup sees the secret. Use one you trust, ideally offline. The input file, the sheet files, your typed files and your printer's memory are all copies you have to think about.
- Whoever collects 3 sheets (your K), plus the passphrase if you set one, gets the secret.
- Each sheet shows the set id, its number, K, and whether a passphrase is needed. The number of grids shows the rough size of the secret (after compression).
- A sheet is all or nothing. Every printed clue is needed, so a smudged or unreadable grid can make that sheet unusable. The spare sheets are your protection.
- Losing more than N minus K sheets loses the secret.
- Unaudited code.

## Format (version 1)

Enough to restore your sheets without this code.

**Grid to 7 bytes.** Solve the puzzle. Walk the 81 cells row by row, starting from an empty grid. At each cell, list in ascending order the digits for which the grid filled so far can still be completed, note the index of the solved digit and the length of the list, then fill that digit in. The indexes are the digits of a mixed-radix number, least significant first. That number is a `1` byte followed by the 7 data bytes, big-endian.

**Grid contents.** 6 data bytes, then CRC-8 (polynomial 0x07, initial value 0) over `[gridIndex mod 256, ...data]`, with `gridIndex` counted from 0.

**Sheet bytes** (the data bytes of all grids, concatenated):

| Offset | Bytes | Meaning |
|---|---|---|
| 0 | 1 | version = 1 |
| 1 | 2 | set id, random |
| 3 | 1 | K |
| 4 | 1 | share number x |
| 5 | 1 | flags: 1 = deflated, 2 = passphrase |
| 6 | 2 | share length, big-endian |
| 8 | n | share, then zero padding to a multiple of 6 |

**Combining.** Each byte of the secret is shared separately with Shamir over GF(256), reduction polynomial 0x11B. Interpolate at x = 0 with any K sheets.

**Secret.** Without a passphrase it is `body || sha256(body)[0..8]`. With one it is `salt(16) || AES-256-GCM(body || sha256(body)[0..8]) || tag(16)`; the 32-byte key and 12-byte nonce are the 44 bytes of `scrypt(NFC(passphrase), salt, N=2^17, r=8, p=1)`. `body` is the file, raw-deflated if flag 1 is set.

## Development

```sh
node --test
```

`src/codec.js` (runs in Node and the browser), `src/shamir.js`, `src/vault.js`, `src/sheet.js`, `cli.js`, and static pages in `web/`.

## License

MIT
