#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { Writable } = require('stream');
const { parseArgs } = require('util');
const { seal, open } = require('./src/vault.js');
const { sheetHtml } = require('./src/sheet.js');

const USAGE = `usage:
  sudoku-vault backup <file> -o <dir> [-k 3] [-n 5] [--passphrase]
  sudoku-vault restore <sheet.txt...> -o <file> [--passphrase]

sheet.txt: one grid per line, in number order. Either the code printed under the grid
(digits are clues, a letter is a run of blanks, a=1 ... z=26) or all 81 cells, "." or 0 for blank.`;

let piped;
const entered = answer => {
  if (!answer) throw Error('no passphrase entered');
  return answer;
};

// never echoed; reads lines from stdin when it is not a terminal
async function ask(question) {
  if (!process.stdin.isTTY) {
    piped ??= fs.readFileSync(0, 'utf8').split(/\r?\n/);
    return entered(piped.shift());
  }
  // raw mode goes on before the prompt appears, so nothing typed at it is echoed by the terminal
  const rl = readline.createInterface({ input: process.stdin, output: new Writable({ write: (c, e, done) => done() }), terminal: true });
  process.stderr.write(question);
  rl.on('SIGINT', () => process.exit(130));
  // Ctrl-D closes readline without answering; after an answer the later resolve does nothing
  const answer = await new Promise(resolve => {
    rl.on('close', () => resolve(''));
    rl.question('', resolve);
  });
  rl.close();
  process.stderr.write('\n');
  return entered(answer);
}

const mustNotExist = f => { if (fs.existsSync(f)) throw Error(`${f} already exists, not overwriting`); };
const write = (f, data) => fs.writeFileSync(f, data, { flag: 'wx', mode: 0o600 });

function readTyped(file) {
  const grids = [];
  fs.readFileSync(file, 'utf8').split('\n').forEach((raw, i) => {
    const line = raw.replace(/\s/g, '');
    if (!line) return;
    const bad = why => Error(`${file} line ${i + 1}: ${why}`);
    let cells = line;
    if (!/^[0-9.]{81}$/.test(line)) {
      // compact code: 1-9 are clues, a letter is a run of blanks (a=1 ... z=26)
      if (!/^[1-9a-z]+$/i.test(line)) {
        const got = line.length === 81 ? 'another character' : line.length;
        throw bad(`expected the code under the grid (digits 1-9 and letters) or 81 characters of 0-9 or ".", got ${got}`);
      }
      cells = line.toLowerCase().replace(/[a-z]/g, c => '.'.repeat(c.charCodeAt(0) - 96));
      if (cells.length !== 81) throw bad(`the code covers ${cells.length} cells, a grid has 81`);
    }
    grids.push(Array.from(cells, c => Number(c) || 0));
  });
  return grids;
}

async function backup(file, { o, k, n, passphrase }) {
  k = Number(k);
  n = Number(n);
  const data = fs.readFileSync(file);
  const targets = Array.from({ length: n <= 255 ? n : 0 }, (_, i) => path.join(o, `sheet-${i + 1}-of-${n}.html`));
  targets.forEach(mustNotExist);
  let pass;
  if (passphrase) {
    pass = await ask('Passphrase: ');
    if (pass !== await ask('Repeat passphrase: ')) throw Error('passphrases do not match');
  }
  const sheets = seal(data, { k, n, passphrase: pass });
  // restore in memory before writing anything, in windows of K that cover every sheet
  for (let i = 0; i < n; i += k) {
    const from = Math.min(i, n - k);
    if (!open(sheets.slice(from, from + k).map(s => s.grids), { passphrase: pass }).equals(data)) throw Error('self-check failed, nothing written');
  }
  fs.mkdirSync(o, { recursive: true });
  sheets.forEach((s, i) => write(targets[i], sheetHtml(s, n)));
  console.log(`Verified and wrote ${n} sheets (${sheets[0].grids.length} grids each) to ${o}. Any ${k} restore.`);
}

async function restore(files, { o, passphrase }) {
  mustNotExist(o);
  const sheets = files.map(readTyped);
  const pass = passphrase ? await ask('Passphrase: ') : undefined;
  let data;
  try {
    data = open(sheets, { passphrase: pass });
  } catch (e) {
    throw Error(e.message.replace(/sheet (\d+)/g, (m, i) => `${m} (${files[i - 1]})`));
  }
  write(o, data);
  console.log(`Restored ${data.length} bytes to ${o}`);
}

async function main() {
  const { values, positionals: [command, ...files] } = parseArgs({
    allowPositionals: true,
    options: {
      o: { type: 'string', short: 'o' },
      k: { type: 'string', short: 'k', default: '3' },
      n: { type: 'string', short: 'n', default: '5' },
      passphrase: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) return console.log(USAGE);
  if (!values.o || !files.length) throw Error(USAGE);
  if (command === 'backup' && files.length === 1) return backup(files[0], values);
  if (command === 'restore') return restore(files, values);
  throw Error(USAGE);
}

main().catch(e => {
  console.error(`error: ${e.message}`);
  process.exitCode = 1;
});
