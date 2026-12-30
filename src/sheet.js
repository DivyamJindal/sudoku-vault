// one printable A4 HTML file per sheet, 6 numbered grids to a page
const REPO = 'https://github.com/DivyamJindal/sudoku-vault';

const table = p => `<table>${Array.from({ length: 9 }, (_, r) =>
  `<tr>${p.slice(9 * r, 9 * r + 9).map(d => `<td>${d || ''}</td>`).join('')}</tr>`).join('')}</table>`;

function sheetHtml(sheet, n) {
  const { setId, x, k, passphrase, grids } = sheet;
  const lock = passphrase ? ' The passphrase is also required.' : '';
  const pages = [];
  for (let at = 0; at < grids.length; at += 6) {
    pages.push(`<section>
<header><h1>Sudoku Vault &middot; set ${setId} &middot; sheet ${x} of ${n} &middot; any ${k} restore</h1>
<p>To restore: type each grid as one line of 81 characters, row by row, "." for blank, in number order,
one text file per sheet. Then, with any ${k} sheets, run
<code>sudoku-vault restore a.txt b.txt ... -o secret${passphrase ? ' --passphrase' : ''}</code>.${lock}
Type only the printed digits. Format 1, tool: ${REPO}</p></header>
<div class="grids">${grids.slice(at, at + 6).map((g, i) =>
      `<figure><figcaption>Grid ${at + i + 1} of ${grids.length}</figcaption>${table(g)}</figure>`).join('')}</div>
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
td{width:8mm;height:8mm;border:.2mm solid #777;text-align:center;font:600 13pt ui-monospace,Menlo,monospace;padding:0}
td:nth-child(3n){border-right:.6mm solid #000}tr:nth-child(3n) td{border-bottom:.6mm solid #000}
</style></head><body>
${pages.join('\n')}
</body></html>
`;
}

module.exports = { sheetHtml };
