// Run from frontend/scripts/ocr-bench (see README.md). Needs the Vite dev server on port 5173.
// Reads every benchmark image with the app's own browser reader (lib/ocr.ts via the Vite dev server) and scores it.
// Usage: node run.cjs [label]   (the raw text of each image is saved to out-<label>.json)
const { chromium } = require('playwright')
const fs = require('fs')
const label = process.argv[2] || 'run'
const norm = (s) => s.toLowerCase().replace(/₹/g, ' ₹ ').replace(/[^\p{L}\p{N}₹]+/gu, ' ').trim().split(/\s+/).filter(Boolean)
function lcs(a, b) {
  const d = Array.from({ length: a.length + 1 }, () => new Int32Array(b.length + 1))
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1])
  return d[a.length][b.length]
}
function score(gt, out) {
  const g = norm(gt.join(' ')), o = norm(out)
  const l = lcs(g, o)
  const lines = out.split('\n').map((x) => norm(x).join(' ')).filter(Boolean)
  // a message is "whole" when its words sit together in ONE line of the output (no broken sentence)
  const whole = gt.filter((m) => { const w = norm(m).join(' '); return lines.some((x) => x.includes(w)) }).length
  return { recall: l / g.length, noise: (o.length - l) / Math.max(o.length, 1), whole: `${whole}/${gt.length}`, wholeN: whole / gt.length }
}
;(async () => {
  const cases = JSON.parse(fs.readFileSync('cases.json'))
  const b = await chromium.launch()
  const p = await b.newPage()
  await p.goto('http://localhost:5173/new')
  const rows = []
  const outs = {}
  for (const c of cases) {
    const b64 = fs.readFileSync(c.file).toString('base64')
    const mime = c.file.endsWith('.jpg') ? 'image/jpeg' : 'image/png'
    const t0 = Date.now()
    const r = await p.evaluate(async ({ b64, mime }) => {
      const m = await import('/src/lib/ocr.ts')
      const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))
      return m.readInBrowser(new Blob([bytes], { type: mime }), () => {})
    }, { b64, mime })
    const s = score(c.gt, r.text)
    outs[c.file] = r.text
    rows.push({ file: c.file, ...s, conf: Math.round(r.confidence), ms: Date.now() - t0 })
  }
  await b.close()
  const avg = (k) => rows.reduce((a, r) => a + r[k], 0) / rows.length
  console.log(`\n== ${label} ==`)
  for (const r of rows) console.log(`${r.file.padEnd(18)} recall ${(r.recall * 100).toFixed(0).padStart(3)}%  noise ${(r.noise * 100).toFixed(0).padStart(3)}%  whole ${r.whole}  conf ${r.conf}  ${r.ms} ms`)
  console.log(`AVERAGE            recall ${(avg('recall') * 100).toFixed(1)}%  noise ${(avg('noise') * 100).toFixed(1)}%  whole ${(avg('wholeN') * 100).toFixed(0)}%`)
  fs.writeFileSync(`out-${label}.json`, JSON.stringify(outs, null, 1))
})()
