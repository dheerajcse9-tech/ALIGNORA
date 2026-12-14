// Run from frontend/scripts/picture-samples: `node make.cjs`. Builds the made-up picture samples of the Sample
// Library (FR-11, FR-37) into public/samples/. Every name, shop and number in them is made up.
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')
const OUT = path.join(__dirname, '../../public/samples')

const wa = (contact, msgs, { day = 'Today', start = 0, top = true } = {}) => {
  const c = { bg: '#efeae2', head: '#f0f2f5', inc: '#ffffff', out: '#d9fdd3', text: '#111b21', time: '#667781' }
  return `<html><body style="margin:0;width:360px;background:${c.bg};font:15px Roboto,Arial,sans-serif;color:${c.text}">
  <div style="display:flex;justify-content:space-between;padding:4px 14px;font-size:12px;background:${c.head}"><span>9:41</span><span>4G ▲ 78%</span></div>
  <div style="background:${c.head};padding:10px 14px;display:flex;gap:10px;align-items:center"><div style="width:36px;height:36px;border-radius:50%;background:#9ab"></div><div><div style="font-weight:600">${contact}</div><div style="font-size:12px;color:${c.time}">online</div></div></div>
  ${top ? `<div style="text-align:center;margin:10px"><span style="background:#fff;font-size:12px;padding:4px 10px;border-radius:6px;color:${c.time}">${day}</span></div>` : '<div style="height:8px"></div>'}
  ${msgs.map((m, i) => `<div style="display:flex;justify-content:${m.me ? 'flex-end' : 'flex-start'};padding:3px 10px"><div style="background:${m.me ? c.out : c.inc};max-width:270px;border-radius:8px;padding:6px 8px 4px;box-shadow:0 1px .5px rgba(0,0,0,.13)">${m.t} <span style="float:right;font-size:11px;color:${c.time};margin:6px 0 0 8px">${m.at ?? `11:${String(4 + start + i * 2).padStart(2, '0')} am`}${m.me ? ' ✓✓' : ''}</span></div></div>`).join('')}
  <div style="display:flex;gap:8px;padding:8px;margin-top:8px"><div style="flex:1;background:${c.head};border-radius:20px;padding:10px 14px;color:${c.time}">Message</div><div style="width:40px;height:40px;border-radius:50%;background:#00a884"></div></div>
  </body></html>`
}

// Low detail: the client has decided almost nothing.
const tuition = wa('Sunita (Tuition)', [
  { t: 'Hello, Sunita here. I run tuition classes for class 8 to 10 in Guntur.' },
  { t: 'I want something online for my classes. App or website, whatever is better.' },
  { me: true, t: 'Sure! What should it do?' },
  { t: 'Parents should see things. Make it simple and not too costly 🙏' },
  { t: 'When can you start?' },
])

// High detail: an email that settles nearly everything.
const P = (t) => `<p style="margin:0 0 11px;line-height:1.45">${t}</p>`
const dental = `<html><body style="margin:0;width:640px;background:#fff;font:14px Arial,sans-serif;color:#202124;padding:20px">
  <div style="font-size:20px;margin-bottom:12px">Website for Smile Care Dental Clinic</div>
  <div style="font-size:13px;color:#5f6368;margin-bottom:16px"><b style="color:#202124">Ramesh, Clinic manager</b> · 9:02 AM (1 hour ago)</div>
  ${P('Hi Kiran,')}
  ${P('Thanks for the call. Here is what we need.')}
  ${P('We need a 5-page website for Smile Care Dental Clinic in Hyderabad: Home, Services, Doctors, Patient Reviews and Contact.')}
  ${P('Patients should book an appointment through a form on the Contact page. The form should send the details to our clinic email.')}
  ${P('No online payments. Patients pay at the clinic.')}
  ${P('It must work well on phones. Please use our logo colours, blue and white.')}
  ${P('Our budget is ₹40,000, paid 50% before you start and 50% at launch.')}
  ${P('The website must be live by 31 January 2027. I will send the doctors’ photos and the text by 10 January.')}
  ${P('We already own the domain. Please set up the hosting.')}
  ${P('Dr. Meena will approve the final design.')}
  <p style="margin:0">Regards,<br>Ramesh</p></body></html>`

// Two screenshots of one chat (the client scrolled and took a second one).
const spice1 = wa('Spice Route Kitchen', [
  { t: 'Hi! I own Spice Route, a small restaurant in Kochi. Got your number from Meera.' },
  { t: 'We want our own website so customers can order food online, not only on delivery apps.' },
  { me: true, t: 'Nice! What should customers be able to do?' },
  { t: 'See the full menu with photos and prices, add dishes to a cart and order for delivery or pickup.' },
])
const spice2 = wa('Spice Route Kitchen', [
  { t: 'Payment by UPI or cash on delivery. Delivery only within 5 km.' },
  { t: 'I also need a page where I can change the menu and mark dishes as sold out.' },
  { me: true, t: 'Got it. Budget and timeline?' },
  { t: 'Budget is around ₹60,000. We need it before our anniversary on 15 February.' },
  { t: 'And make it look premium 😊' },
], { start: 8, top: false })

;(async () => {
  fs.mkdirSync(OUT, { recursive: true })
  const b = await chromium.launch()
  const shot = async (name, html, w, dpr = 2, opts = {}) => {
    const p = await b.newPage({ deviceScaleFactor: dpr, viewport: { width: w, height: 400 } })
    await p.setContent(html)
    await p.screenshot({ path: path.join(OUT, name), fullPage: true, ...opts })
    await p.close()
  }
  await shot('tuition-chat.png', tuition, 360)
  await shot('dental-email.png', dental, 680, 1.5)
  await shot('restaurant-chat-1.png', spice1, 360)
  await shot('restaurant-chat-2.png', spice2, 360)
  // the photo of handwritten-style notes and the bakery chat come from the image-reading benchmark
  fs.copyFileSync(path.join(__dirname, '../ocr-bench/photo-notes.jpg'), path.join(OUT, 'gym-notes-photo.jpg'))
  await b.close()
  console.log('made', fs.readdirSync(OUT))
})()
