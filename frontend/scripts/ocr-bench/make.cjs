// Run from frontend/scripts/ocr-bench (see README.md). Needs the Vite dev server on port 5173.
// Builds realistic test images whose exact message text we know (ground truth), for the OCR benchmark.
const { chromium } = require('playwright')
const fs = require('fs')
const MSGS = [
  { me: false, t: 'Hi, I got your number from Anil. I run a small bakery in Vizag called Sweet Crumbs. 🎂' },
  { me: false, t: 'I need a website where customers can see our cakes, order online and pay by UPI or card.' },
  { me: true, t: 'Sure! Do you have a budget and a date in mind?' },
  { me: false, t: 'Budget is around ₹25,000. We want it live before 20 January because of the new branch opening.' },
  { me: false, t: 'Also pls add a gallery page and a contact form. Can we talk tomorrow at 10:30 am?' },
  { me: true, t: 'Yes, 10:30 works for me.' },
  { me: false, t: 'Great, thanks! Make it modern and simple, e-commerce type but not too costly. 🙏🙏' },
]
const gt = MSGS.map((m) => m.t)
const wa = (dark) => {
  const c = dark
    ? { bg: '#0b141a', head: '#202c33', inc: '#202c33', out: '#005c4b', text: '#e9edef', time: '#8696a0', chip: '#182229' }
    : { bg: '#efeae2', head: '#f0f2f5', inc: '#ffffff', out: '#d9fdd3', text: '#111b21', time: '#667781', chip: '#ffffff' }
  return `<html><body style="margin:0;width:360px;background:${c.bg};font:15px Roboto,Arial,sans-serif;color:${c.text}">
  <div style="display:flex;justify-content:space-between;padding:4px 14px;font-size:12px;background:${c.head}"><span>9:41</span><span>4G ▲ 86%</span></div>
  <div style="background:${c.head};padding:10px 14px;display:flex;gap:10px;align-items:center"><div style="width:36px;height:36px;border-radius:50%;background:#8a9"></div><div><div style="font-weight:600">Lakshmi Bakery</div><div style="font-size:12px;color:${c.time}">online</div></div></div>
  <div style="text-align:center;margin:10px"><span style="background:${c.chip};font-size:12px;padding:4px 10px;border-radius:6px;color:${c.time}">Today</span></div>
  ${MSGS.map((m, i) => `<div style="display:flex;justify-content:${m.me ? 'flex-end' : 'flex-start'};padding:3px 10px"><div style="background:${m.me ? c.out : c.inc};max-width:270px;border-radius:8px;padding:6px 8px 4px;box-shadow:0 1px .5px rgba(0,0,0,.13)">${m.t} <span style="float:right;font-size:11px;color:${c.time};margin:6px 0 0 8px">10:${12 + i} am${m.me ? ' ✓✓' : ''}</span></div></div>`).join('')}
  <div style="display:flex;gap:8px;padding:8px;margin-top:8px"><div style="flex:1;background:${c.head};border-radius:20px;padding:10px 14px;color:${c.time}">Message</div><div style="width:40px;height:40px;border-radius:50%;background:#00a884"></div></div>
  </body></html>`
}
const insta = `<html><body style="margin:0;width:375px;background:#fff;font:15px -apple-system,Arial,sans-serif;color:#000">
  <div style="padding:12px 16px;font-weight:600;border-bottom:1px solid #eee">sweetcrumbs.vizag</div>
  ${MSGS.map((m) => `<div style="display:flex;justify-content:${m.me ? 'flex-end' : 'flex-start'};padding:3px 12px"><div style="max-width:260px;border-radius:20px;padding:9px 13px;${m.me ? 'background:linear-gradient(135deg,#7b2ff7,#3b82f6);color:#fff' : 'background:#efefef'}">${m.t}</div></div>`).join('')}
  <div style="margin:10px;border:1px solid #ddd;border-radius:22px;padding:10px 14px;color:#999">Message...</div></body></html>`
const email = `<html><body style="margin:0;width:640px;background:#fff;font:14px Arial,sans-serif;color:#202124;padding:20px">
  <div style="font-size:20px;margin-bottom:12px">Website for Sweet Crumbs</div>
  <div style="font-size:13px;color:#5f6368;margin-bottom:16px"><b style="color:#202124">Lakshmi Rao</b> &lt;lakshmi.r@example.com&gt; · 9:14 AM (2 hours ago)</div>
  ${MSGS.filter((m) => !m.me).map((m) => `<p style="margin:0 0 12px;line-height:1.45">${m.t}</p>`).join('')}
  <p>Regards,<br>Lakshmi</p></body></html>`
const gtEmail = MSGS.filter((m) => !m.me).map((m) => m.t).concat(['Regards,', 'Lakshmi'])
const notes = `<html><body style="margin:0;width:390px;background:#fffbe6;font:17px Georgia,serif;color:#333;padding:18px">
  <div style="font-size:22px;font-weight:bold;margin-bottom:10px">Client - Ravi (gym app)</div>
  <div>• App for gym members, Android and iPhone</div><div>• Members book slots and see diet plans</div>
  <div>• Trainer login, attendance, monthly fees via UPI</div><div>• Jaldi chahiye, Diwali se pehle launch</div>
  <div>• Budget kam hai, around ₹60,000</div></body></html>`
const gtNotes = ['Client - Ravi (gym app)', 'App for gym members, Android and iPhone', 'Members book slots and see diet plans', 'Trainer login, attendance, monthly fees via UPI', 'Jaldi chahiye, Diwali se pehle launch', 'Budget kam hai, around ₹60,000']
;(async () => {
  const b = await chromium.launch()
  const shot = async (name, html, dpr, opts = {}, w = 360) => {
    const p = await b.newPage({ deviceScaleFactor: dpr, viewport: { width: w, height: 400 } })
    await p.setContent(html)
    await p.screenshot({ path: name, fullPage: true, ...opts })
    await p.close()
  }
  const cases = []
  await shot('wa-light.png', wa(false), 3); cases.push({ file: 'wa-light.png', gt })
  await shot('wa-dark.png', wa(true), 3); cases.push({ file: 'wa-dark.png', gt })
  await shot('insta.png', insta, 3, {}, 375); cases.push({ file: 'insta.png', gt })
  await shot('desktop-small.png', wa(false).replace('font:15px', 'font:13px'), 1); cases.push({ file: 'desktop-small.png', gt })
  await shot('email.png', email, 2, {}, 680); cases.push({ file: 'email.png', gt: gtEmail })
  await shot('notes.jpg', notes, 2, { type: 'jpeg', quality: 70 }, 426); cases.push({ file: 'notes.jpg', gt: gtNotes })
  // a phone photo of a laptop screen: tilted, slightly soft, uneven light, JPEG, smaller
  const src = 'data:image/png;base64,' + fs.readFileSync('wa-light.png').toString('base64')
  const photo = `<html><body style="margin:0;background:#3a3a3a;width:900px;padding:30px"><div style="position:relative;transform:rotate(2.5deg);filter:blur(.7px) contrast(.85) brightness(.95)"><img src="${src}" style="width:820px;display:block"><div style="position:absolute;inset:0;background:linear-gradient(120deg,rgba(255,255,255,.25),rgba(0,0,0,.18))"></div></div></body></html>`
  await shot('photo.jpg', photo, 1, { type: 'jpeg', quality: 60 }, 960); cases.push({ file: 'photo.jpg', gt })
  // forwarded on WhatsApp: shrunk and heavily compressed
  const fwd = `<html><body style="margin:0;width:540px"><img src="${src}" style="width:540px;display:block"></body></html>`
  await shot('forwarded.jpg', fwd, 1, { type: 'jpeg', quality: 35 }, 540); cases.push({ file: 'forwarded.jpg', gt })
  // a darker, more tilted, softer photo
  const hard = `<html><body style="margin:0;background:#222;width:760px;padding:20px"><div style="position:relative;transform:rotate(-4deg) skewX(2deg);filter:blur(1.1px) contrast(.7) brightness(.8)"><img src="${src}" style="width:700px;display:block"><div style="position:absolute;inset:0;background:radial-gradient(circle at 20% 30%,rgba(255,255,230,.35),rgba(0,0,0,.3))"></div></div></body></html>`
  await shot('photo-hard.jpg', hard, 1, { type: 'jpeg', quality: 45 }, 800); cases.push({ file: 'photo-hard.jpg', gt })
  const srcD = 'data:image/png;base64,' + fs.readFileSync('wa-dark.png').toString('base64')
  const pdark = `<html><body style="margin:0;background:#555;width:760px;padding:20px"><div style="position:relative;transform:rotate(3deg);filter:blur(.9px) contrast(.8)"><img src="${srcD}" style="width:700px;display:block"><div style="position:absolute;inset:0;background:linear-gradient(200deg,rgba(255,255,255,.18),rgba(0,0,0,.2))"></div></div></body></html>`
  await shot('photo-dark.jpg', pdark, 1, { type: 'jpeg', quality: 50 }, 800); cases.push({ file: 'photo-dark.jpg', gt })
  const srcN = 'data:image/jpeg;base64,' + fs.readFileSync('notes.jpg').toString('base64')
  const pnote = `<html><body style="margin:0;background:#6b5a45;width:760px;padding:30px"><div style="position:relative;transform:rotate(-3deg);filter:blur(.8px) contrast(.75) sepia(.3)"><img src="${srcN}" style="width:680px;display:block"><div style="position:absolute;inset:0;background:radial-gradient(circle at 80% 70%,rgba(0,0,0,.35),rgba(255,255,255,.1))"></div></div></body></html>`
  await shot('photo-notes.jpg', pnote, 1, { type: 'jpeg', quality: 50 }, 800); cases.push({ file: 'photo-notes.jpg', gt: gtNotes })
  fs.writeFileSync('cases.json', JSON.stringify(cases, null, 1))
  await b.close()
  console.log('made', cases.length)
})()
