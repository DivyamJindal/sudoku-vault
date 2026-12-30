# Sudoku vault: design (approved)

## Intent
Back up small, critical secrets (2FA seeds, recovery codes, keys) on paper as sudoku puzzles,
split so that several sheets are needed to restore. A public GitHub project people have a reason to use.

## Goals
- Any 3 of 5 sheets restore (both numbers configurable). Fewer reveal nothing about the content.
- Works on any file as bytes; aimed at files up to about 4 KB, with a clear refusal above that.
- Restore needs no network and no phone camera: type the clues.

## Non-goals and anti-goals
- Not a general file store. No accounts, server or sync.
- No home-made cryptography. No claim that the scheme cannot be broken.
- Must not be possible to print sheets that cannot be restored: every backup is restored once before it is shown.

## Approaches
- A. Puzzle-book backup CLI: useful, niche. 
- B. Secret-note web page: shareable, toy.
- C. Any-file encoder: demo.
Picked: all three, as one core. A and C are the CLI; B is the web page. 2FA seeds lead.

## Design
Pipeline: file -> compress -> encrypt -> Shamir split -> 7-byte chunks -> one grid each -> erase to puzzle.

- Secrecy from splitting: Shamir secret sharing over GF(256). With fewer than the threshold,
  sheets carry no information about the secret (only its rough size). This holds against any computer.
- Optional passphrase: AES-256-GCM with a key from scrypt. No public-key cryptography anywhere,
  so attacks on RSA, elliptic curves or lattices do not apply.
- Damage: a lost sheet is covered by the threshold; every printed clue is needed, so the spare sheets cover an unreadable grid; each grid
  carries a checksum so typos are located.
- Output: one printable HTML file per sheet (print to PDF).
- Single file of Python or JavaScript: **JavaScript**, so the CLI and web page share the codec. Node
  built-ins only (crypto, zlib); no npm dependencies.

## Limits to state in the README
- The computer used to create or restore sees the secret. Use one you trust, ideally offline.
- Whoever collects the threshold number of sheets (and the passphrase, if set) gets the secret.
- Unaudited code.

## Left to the builder
Page header layout, checksum size, CLI flag names.
