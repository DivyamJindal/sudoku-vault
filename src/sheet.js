// one printable A4 HTML file per sheet, 6 numbered grids to a page
const REPO = 'https://github.com/DivyamJindal/sudoku-vault';

const table = p => `<table>${Array.from({ length: 9 }, (_, r) =>
  `<tr>${p.slice(9 * r, 9 * r + 9).map(d => `<td>${d || ''}</td>`).join('')}</tr>`).join('')}</table>`;

// the line to type for a grid: clues as digits, each run of blanks as one letter (a=1 ... z=26)
const compact = p => p.map(d => d || '.').join('').replace(/\.{1,26}/g, run => String.fromCharCode(96 + run.length));

function sheetHtml(sheet, n) {
  const { setId, x, k, passphrase, grids } = sheet;
  const lock = passphrase ? ' The passphrase is also required.' : '';
  const pages = [];
  for (let at = 0; at < grids.length; at += 6) {
    pages.push(`<section>
<header><h1>Sudoku Vault &middot; set ${setId} &middot; sheet ${x} of ${n} &middot; any ${k} restore</h1>
<p>To restore: for each grid, type the code printed under it as one line, in number order, one text file per sheet.
In the code, digits are clues and a letter is a run of blanks (a=1 ... z=26). Typing all 81 cells, "." for blank,
works too. Then, with any ${k} sheets, run
<code>sudoku-vault restore a.txt b.txt ... -o secret${passphrase ? ' --passphrase' : ''}</code>.${lock}
Do not type digits you pencil in yourself. Format 1, tool: ${REPO}</p></header>
<div class="grids">${grids.slice(at, at + 6).map((g, i) =>
      `<figure><figcaption>Grid ${at + i + 1} of ${grids.length}</figcaption>${table(g)}<code class="line">${compact(g)}</code></figure>`).join('')}</div>
</section>`);
  }
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Sudoku Vault ${setId} sheet ${x} of ${n}</title>
<style>
@page{size:A4;margin:10mm}
body{margin:0 auto;width:190mm;font:9pt/1.35 system-ui,sans-serif;color:#000;background:#fff}
section{break-after:page}section:last-child{break-after:auto}
h1{font-size:13pt;margin:0 0 1mm}p{margin:0 0 3mm}
.grids{display:grid;grid-template-columns:1fr 1fr;gap:3mm 8mm;justify-items:center}
figure{margin:0;break-inside:avoid}figcaption{font-weight:700;margin-bottom:1mm}
table{border-collapse:collapse;border:.6mm solid #000}
td{width:7.5mm;height:7.5mm;border:.2mm solid #777;text-align:center;font:600 13pt ui-monospace,Menlo,monospace;padding:0}
.line{display:block;margin-top:1mm;text-align:center;white-space:nowrap;font:7.5pt ui-monospace,Menlo,monospace}
td:nth-child(3n){border-right:.6mm solid #000}tr:nth-child(3n) td{border-bottom:.6mm solid #000}
</style></head><body>
${pages.join('\n')}
</body></html>
`;
}

module.exports = { sheetHtml };
