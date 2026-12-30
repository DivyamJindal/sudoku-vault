const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vault-'));
test.after(() => fs.rmSync(dir, { recursive: true }));
const at = f => path.join(dir, f);
const cli = (args, input) => spawnSync(process.execPath, [path.join(__dirname, '../cli.js'), ...args], { encoding: 'utf8', input });

// what a person would type from a printed sheet: one 81-character line per grid
const typed = html => [...html.matchAll(/<table[\s\S]*?<\/table>/g)]
  .map(t => [...t[0].matchAll(/<td>(\d?)<\/td>/g)].map(m => m[1] || '.').join(''))
  .join('\n') + '\n';
const typeOut = (out, ...sheets) => sheets.map(i => {
  const f = at(`${out}-${i}.txt`);
  fs.writeFileSync(f, typed(fs.readFileSync(at(`${out}/sheet-${i}-of-5.html`), 'utf8')));
  return f;
});

const secret = crypto.randomBytes(32);
fs.writeFileSync(at('secret'), secret);

test('backup, type three sheets, restore', () => {
  const b = cli(['backup', at('secret'), '-o', at('plain')]);
  assert.strictEqual(b.status, 0, b.stderr);
  assert.strictEqual(fs.readdirSync(at('plain')).length, 5);
  const files = typeOut('plain', 5, 1, 3);
  const r = cli(['restore', ...files, '-o', at('restored')]);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(fs.readFileSync(at('restored')), secret);
});

// the compact code printed under each grid: digits are clues, letters are runs of blanks
const codes = html => [...html.matchAll(/<code class="line">([^<]*)<\/code>/g)].map(m => m[1]);

test('compact codes printed on the sheet restore, in either case', () => {
  const files = [2, 3, 4].map(i => {
    const html = fs.readFileSync(at(`plain/sheet-${i}-of-5.html`), 'utf8');
    const lines = codes(html);
    assert.strictEqual(lines.length, 8);
    const expanded = lines.map(l => l.replace(/[a-z]/g, c => '.'.repeat(c.charCodeAt(0) - 96)));
    assert.strictEqual(expanded.join('\n') + '\n', typed(html));
    const f = at(`compact-${i}.txt`);
    // upper case, stray spaces and a mix with the 81-character form are all fine
    fs.writeFileSync(f, [expanded[0], lines[1].toUpperCase(), ` ${lines[2].slice(0, 9)} ${lines[2].slice(9)}`, ...lines.slice(3)].join('\r\n'));
    return f;
  });
  const r = cli(['restore', ...files, '-o', at('from-compact')]);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(fs.readFileSync(at('from-compact')), secret);
});

test('bad compact lines name file and line', () => {
  const f = at('bad.txt');
  for (const [line, message] of [
    ['zzz', /bad\.txt line 2: .*78 cells/],
    ['zzzd', /bad\.txt line 2: .*82 cells/],
    ['1zzz.', /bad\.txt line 2: /],
    ['0zzzb', /bad\.txt line 2: /],
    ['zzz!c', /bad\.txt line 2: /],
  ]) {
    fs.writeFileSync(f, `zzzc\n${line}\n`);
    assert.match(cli(['restore', f, '-o', at('x')]).stderr, message, line);
  }
  assert(!fs.existsSync(at('x')));
});

test('never overwrites', () => {
  fs.writeFileSync(at('keep'), 'mine');
  const r = cli(['restore', ...typeOut('plain', 1, 2, 3), '-o', at('keep')]);
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /already exists/);
  assert.strictEqual(fs.readFileSync(at('keep'), 'utf8'), 'mine');
  assert.match(cli(['backup', at('secret'), '-o', at('plain')]).stderr, /already exists/);
});

test('typing errors name the file', () => {
  const files = typeOut('plain', 1, 2, 3);
  const lines = fs.readFileSync(files[1], 'utf8').split('\n');
  lines[2] = lines[2].slice(1);
  fs.writeFileSync(files[1], lines.join('\n'));
  assert.match(cli(['restore', ...files, '-o', at('x')]).stderr, /plain-2\.txt line 3: .*got 80/);
  assert.match(cli(['restore', files[0], files[2], '-o', at('x')]).stderr, /need 1 more/);
  assert(!fs.existsSync(at('x')));
});

test('passphrase is read from stdin, not arguments', () => {
  const b = cli(['backup', at('secret'), '-o', at('locked'), '--passphrase'], 'hunter2\nhunter2\n');
  assert.strictEqual(b.status, 0, b.stderr);
  const files = typeOut('locked', 1, 2, 3);
  const bad = cli(['restore', ...files, '-o', at('y'), '--passphrase'], 'nope\n');
  assert.strictEqual(bad.status, 1);
  assert.match(bad.stderr, /wrong passphrase/);
  assert(!fs.existsSync(at('y')));
  assert.strictEqual(cli(['restore', ...files, '-o', at('y'), '--passphrase'], 'hunter2\n').status, 0);
  assert.deepStrictEqual(fs.readFileSync(at('y')), secret);
  assert.match(cli(['backup', at('secret'), '-o', at('z'), '--passphrase'], 'a\nb\n').stderr, /do not match/);
});

const noExpect = spawnSync('expect', ['-v']).error && 'expect is not installed';
// Ctrl-D at the real (terminal) prompt
const ctrlD = args => spawnSync('expect', ['-c', `set timeout 60
spawn {${process.execPath}} {${path.join(__dirname, '../cli.js')}} ${args.map(a => `{${a}}`).join(' ')}
expect "Passphrase: "
send "\\004"
expect eof
exit [lindex [wait] 3]`], { encoding: 'utf8' });

test('no passphrase entered is an error', { skip: noExpect }, () => {
  for (const args of [['backup', at('secret'), '-o', at('none'), '--passphrase'], ['restore', ...typeOut('locked', 1, 2, 3), '-o', at('none'), '--passphrase']]) {
    const r = ctrlD(args);
    assert.strictEqual(r.status, 1, `${args[0]}: ${r.stdout}`);
    assert.match(r.stdout, /no passphrase entered/);
    assert(!fs.existsSync(at('none')));
  }
});

test('closed stdin is an error', () => {
  for (const args of [['backup', at('secret'), '-o', at('none')], ['restore', ...typeOut('locked', 1, 2, 3), '-o', at('none')]]) {
    const r = cli([...args, '--passphrase'], '');
    assert.strictEqual(r.status, 1);
    assert.match(r.stderr, /no passphrase entered/);
    assert(!fs.existsSync(at('none')));
  }
});

test('refuses oversize input and bad numbers', () => {
  fs.writeFileSync(at('big'), Buffer.alloc(4097));
  assert.match(cli(['backup', at('big'), '-o', at('no')]).stderr, /1 to 4096/);
  assert.match(cli(['backup', at('secret'), '-o', at('no'), '-k', '9']).stderr, /2 <= K/);
  assert(!fs.existsSync(at('no')));
});
