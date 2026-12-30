# Sudoku Vault Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Split a small secret into printable sudoku sheets, any K of N of which restore it.

**Architecture:** One dependency-free codec turns 7 bytes into a sudoku and back. A vault layer compresses, optionally encrypts, splits with Shamir and frames the bytes. A CLI and a web note page sit on top.

**Tech Stack:** Node built-ins (`crypto`, `zlib`, `node:test`), plain HTML/JS. No npm dependencies. Node 20+.

**Spec:** `docs/superpowers/specs/2026-12-31-sudoku-vault-design.md`

## Global Constraints
- Defaults K=3, N=5; `2 <= K <= N <= 255`.
- Input 1 to 4096 bytes; anything else is refused with a clear message.
- No public-key cryptography, no home-made ciphers. No claim that the scheme cannot be broken.
- No backup is written until it has been restored once in memory.
- Git: the project is its own repository.

## Format (fixed here)
- Secret before splitting: `body || sha256(body)[0..8]`. `body` = file bytes, raw-deflated only if smaller.
- With passphrase: `salt(16) || AES-256-GCM(secret) || tag(16)`; key+nonce = `scryptSync(pass, salt, 44, {N: 2**17, r: 8, p: 1, maxmem: 2**28})`.
- Header per sheet (6 bytes, fills grid 0): version=1, setId(2), K, x, flags (1=deflated, 2=passphrase).
- Grid 1 starts with share length (2 bytes), then the share, zero padded.
- Every grid: 6 data bytes + CRC-8 (poly 0x07) over `[gridIndex, ...data]`.

## Review Focus
- A mistyped clue: restore names the sheet and grid, never returns wrong bytes.
- Sheets mixed from two backups: refused by setId.
- Same sheet given twice: counts once.
- Fewer than K sheets: says how many more are needed.
- Wrong passphrase: clear error, no output file.

---

### Task 1: Fast grid codec
**Files:** Create `src/codec.js`, `test/codec.test.js`
**Produces:** `encodeGrid(bytes7: Uint8Array): number[81]`, `decodeGrid(full: number[81]): Uint8Array(7)`, `puzzle(full): number[81]` (0 = blank), `solve(p): number[81]` (throws unless exactly one solution). Works as a browser script and via `require`.
- [ ] Test: 500 random 7-byte round trips through `encodeGrid → puzzle → solve → decodeGrid`, plus all-zero and all-0xFF; average under 20 ms each.
- [ ] Test: a fixed input matches a pinned 81-digit string (format never drifts).
- [ ] Test: `solve` throws on a contradictory grid and on an empty grid.
- [ ] Run `node --test`, expect FAIL.
- [ ] Port the logic from `index.html`, using 9-bit masks for rows, columns and boxes (today it takes about 400 ms per grid).
- [ ] Run `node --test`, expect PASS. Commit.

### Task 2: Shamir split
**Files:** Create `src/shamir.js`, `test/shamir.test.js`
**Produces:** `split(secret: Buffer, k, n): {x, y: Buffer}[]`, `combine(shares): Buffer`. GF(256), polynomial 0x11B, coefficients from `crypto.randomBytes`.
- [ ] Test: every 3 of 5 subsets restore a 100-byte secret; 2 shares give a different result; duplicate `x` throws; bad K/N throws.
- [ ] Run (FAIL), implement, run (PASS), commit.

### Task 3: Vault format
**Files:** Create `src/vault.js`, `test/vault.test.js`
**Consumes:** Tasks 1 and 2.
**Produces:** `seal(data, {k, n, passphrase?}): {setId, x, k, grids: number[81][]}[]` (puzzles), `open(sheets: number[81][][], {passphrase?}): Buffer`.
- [ ] Test: 32-byte and 4096-byte inputs restore from 3 of 5; 0 and 4097 bytes throw.
- [ ] Test each Review Focus line with its error message: `/sheet 2, grid 3/`, `/different backups/`, `/need 1 more/`, `/passphrase/`.
- [ ] Run (FAIL), implement the Format section, run (PASS), commit.

### Task 4: CLI and printable sheets
**Files:** Create `src/sheet.js`, `cli.js`, `test/cli.test.js`, `package.json` (bin `sudoku-vault`)
**Produces:**
- `sheetHtml(sheet, n): string`: print-ready, 6 grids per A4 page, each numbered; header shows set id, sheet x of N, "any K restore", and restore instructions.
- `sudoku-vault backup <file> -o <dir> [-k 3] [-n 5] [--passphrase]`
- `sudoku-vault restore <sheet.txt...> -o <file> [--passphrase]`. Typed format: one grid per line, 81 characters, `.` or `0` for blank.
- The passphrase is prompted without echo, never taken as an argument.
- [ ] Test: backup, turn the HTML of 3 sheets into typed text, restore, compare bytes; restore refuses to overwrite an existing file; a short line reports file and line number.
- [ ] Run (FAIL), implement (`seal`, then `open` to verify, then write), run (PASS), commit.

### Task 5: Secret-note page and README
**Files:** Create `web/note.html`, `README.md`, `LICENSE` (MIT)
**Consumes:** `src/codec.js`.
- [ ] Note page: type a note (max 60 bytes), get playable puzzles; paste puzzles, read the note. Says plainly it is not encryption.
- [ ] README: 2FA seed walkthrough, the "Limits" section from the spec, how much typing a restore takes, explainer as `web/explain.html` (move `index.html`).
- [ ] Verify the note round trip in the `browse` skill with no console errors. Commit.

Pushing to GitHub is not part of this plan; ask first.
