// FR-43: Free and Pro plans. Pro is bought with Razorpay in TEST MODE: no real money, the test payment details are
// shown on the page. Every feature stays on Free (judges and guests are never blocked); Pro adds only the
// freelancer's business name and logo on documents and proposals.
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { AlertIcon, CheckIcon, ShieldIcon } from '../components/icons'
import { Toast } from '../components/ui'
import { ApiError, LIVE } from '../lib/api'
import { shortDate } from '../lib/account'
import { billing, openCheckout, rememberPlan, rupees, safeLogo, TEST_PAYMENT, type Plan } from '../lib/billing'
import { copyText } from '../lib/clipboard'
import { useTitle } from '../lib/useTitle'
import { useAuth } from '../state/auth'

const card = 'rounded-2xl border border-line bg-white p-5 sm:p-6'
const eyebrow = 'text-xs font-semibold tracking-[0.14em] text-muted uppercase'
const primary =
  'rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50'
const input =
  'w-full rounded-lg border border-line bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none'

const message = (e: unknown, fallback: string) =>
  e instanceof ApiError && e.message ? e.message : e instanceof Error && e.message ? e.message : fallback

const FREE = [
  'Every review feature: Confirmed / Unclear / Missing with exact quotes',
  'Client questions, client link and Clarify Chat',
  'Client document and SRS, proposal and Scope Lock, Plan tab',
  'Teams, saved projects, image and WhatsApp intake',
]
const PRO = [
  'Everything in Free',
  'Your business name on documents and proposals',
  'Your logo on them too (PDF and share links)',
]

/** A logo is drawn smaller in the browser (at most 320 px wide or high) so it stays under the server's 150 KB. */
async function shrinkLogo(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Please pick a PNG, JPEG or WebP image.')
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('This image could not be opened.'))
      i.src = url
    })
    const scale = Math.min(1, 320 / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    let data = canvas.toDataURL('image/png') // keeps a transparent background
    if (data.length > 190_000) data = canvas.toDataURL('image/jpeg', 0.85)
    if (data.length > 190_000) throw new Error('This logo is too detailed. Please use a simpler or smaller image.')
    return data
  } finally {
    URL.revokeObjectURL(url)
  }
}

function TestModeNote() {
  const [copied, setCopied] = useState<string | null>(null)
  const copy = async (v: string) => {
    if (await copyText(v)) {
      setCopied(v)
      setTimeout(() => setCopied(null), 1500)
    }
  }
  return (
    <section className="rounded-2xl border border-warn/40 bg-warn-bg p-5" aria-labelledby="test-mode">
      <h2 id="test-mode" className="flex items-center gap-2 font-semibold text-warn">
        <AlertIcon width={18} height={18} aria-hidden /> Test mode: no real money
      </h2>
      <p className="mt-1 text-sm text-ink">
        Payments run in Razorpay’s test mode. Nothing is charged, ever. To try it, pay with these test details in
        Razorpay’s window:
      </p>
      <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        <li className="rounded-xl bg-white p-3">
          <p className="text-xs text-muted">UPI ID</p>
          <p className="mt-0.5 flex items-center gap-2 font-mono font-semibold">
            {TEST_PAYMENT.upi}
            <button
              type="button"
              onClick={() => copy(TEST_PAYMENT.upi)}
              className="text-xs font-sans text-brand-700 hover:underline"
            >
              {copied === TEST_PAYMENT.upi ? 'Copied' : 'Copy'}
            </button>
          </p>
        </li>
        <li className="rounded-xl bg-white p-3">
          <p className="text-xs text-muted">or test card (any future expiry, any CVV)</p>
          <p className="mt-0.5 flex items-center gap-2 font-mono font-semibold">
            {TEST_PAYMENT.card}
            <button
              type="button"
              onClick={() => copy(TEST_PAYMENT.card.replace(/ /g, ''))}
              className="text-xs font-sans text-brand-700 hover:underline"
            >
              {copied === TEST_PAYMENT.card.replace(/ /g, '') ? 'Copied' : 'Copy'}
            </button>
          </p>
        </li>
      </ul>
      <p className="mt-2 text-xs text-muted">
        More test cards:{' '}
        <a href={TEST_PAYMENT.docs} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
          Razorpay’s test card list
        </a>
        . Your card or UPI details go to Razorpay only, never to ALIGNORA.
      </p>
    </section>
  )
}

function BrandingForm({ plan, onSaved }: { plan: Plan; onSaved: (p: Plan, note: string) => void }) {
  const [name, setName] = useState(plan.branding?.name ?? '')
  const [logo, setLogo] = useState<string | null>(safeLogo(plan.branding?.logo))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    try {
      setLogo(await shrinkLogo(file))
    } catch (err) {
      setError(message(err, 'This image could not be used.'))
    }
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      onSaved(
        await billing.saveBranding({ name: name.trim() || null, logo }),
        'Saved. Your documents and proposals now show it.',
      )
    } catch (err) {
      setError(message(err, 'Could not save. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className={`${card} mt-4`} aria-labelledby="branding">
      <h2 id="branding" className="font-display text-xl font-bold">
        Your business on documents
      </h2>
      <p className="mt-1 text-sm text-muted">
        Shown at the top of your client document, SRS and proposals: in the app, on share links and in the PDF.
      </p>
      <label className="mt-4 block text-sm font-medium" htmlFor="biz-name">
        Business name
      </label>
      <input
        id="biz-name"
        className={`${input} mt-1 max-w-md`}
        maxLength={80}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="e.g. Asha Web Studio"
      />
      <p className="mt-4 text-sm font-medium">Logo</p>
      <div className="mt-1 flex flex-wrap items-center gap-3">
        {logo ? (
          <img
            src={logo}
            alt="Your logo"
            className="h-12 w-auto max-w-40 rounded border border-line object-contain p-1"
          />
        ) : (
          <span className="text-sm text-muted">No logo yet</span>
        )}
        <label className="cursor-pointer rounded-lg border border-line px-3 py-1.5 text-sm font-medium hover:bg-canvas focus-within:ring-2 focus-within:ring-brand-500">
          {logo ? 'Change logo' : 'Upload logo'}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={pick}
            className="sr-only"
            aria-label="Upload logo"
          />
        </label>
        {logo && (
          <button type="button" onClick={() => setLogo(null)} className="text-sm text-muted hover:text-ink">
            Remove logo
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-muted">PNG, JPEG or WebP. We make it smaller on your device before saving.</p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-miss">
          {error}
        </p>
      )}
      <button type="submit" className={`${primary} mt-4`} disabled={busy}>
        {busy ? 'Saving…' : 'Save'}
      </button>
    </form>
  )
}

export function Pricing() {
  useTitle('Plans · ALIGNORA')
  const { user, ready } = useAuth()
  const [plan, setPlan] = useState<Plan | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [payError, setPayError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    if (!LIVE || !ready) return
    billing
      .plan()
      .then(setPlan)
      .catch(() => setLoadError('Could not load the plans. Please refresh the page.'))
  }, [ready, user])

  const show = (t: string) => {
    setToast(t)
    setTimeout(() => setToast(null), 3000)
  }

  const update = (p: Plan, note: string) => {
    setPlan(p)
    if (user) rememberPlan(user, p)
    show(note)
  }

  const buy = async () => {
    setBusy(true)
    setPayError(null)
    try {
      const order = await billing.order()
      const result = await openCheckout(order)
      if (result.kind === 'cancelled') setPayError('Payment cancelled. Nothing was charged and your plan is unchanged.')
      else if (result.kind === 'failed') setPayError(`${result.message} Your plan is unchanged.`)
      else {
        const p = await billing.verify(result.paid)
        update(p, 'Payment verified. Pro is on.')
      }
    } catch (err) {
      setPayError(message(err, 'The payment could not be started. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  const isPro = plan?.plan === 'pro'
  const price = plan ? rupees(plan.price) : '₹499'
  const days = plan?.days ?? 30

  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-5 pt-10 pb-16">
        <p className={eyebrow}>Plans</p>
        <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">Free for everything. Pro for your brand.</h1>
        <p className="mt-3 max-w-2xl text-muted">
          Every feature of ALIGNORA works on Free, with or without an account. Pro puts your business name and logo on
          the documents and proposals you send to clients.
        </p>

        <div className="mt-6">
          <TestModeNote />
        </div>

        {!LIVE && <p className="mt-6 text-sm text-muted">This preview has no server, so plans can’t be bought here.</p>}
        {loadError && (
          <p role="alert" className="mt-6 text-sm text-miss">
            {loadError}
          </p>
        )}

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <section className={card} aria-labelledby="plan-free">
            <h2 id="plan-free" className="font-display text-xl font-bold">
              Free
            </h2>
            <p className="mt-1 font-display text-3xl font-bold">₹0</p>
            <ul className="mt-4 space-y-2 text-sm">
              {FREE.map((f) => (
                <li key={f} className="flex gap-2">
                  <CheckIcon width={16} height={16} className="mt-0.5 shrink-0 text-ok" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
            {plan?.plan === 'free' && <p className="mt-4 text-sm font-semibold text-ok">Your plan now</p>}
          </section>

          <section className={`${card} border-brand-500`} aria-labelledby="plan-pro">
            <h2 id="plan-pro" className="font-display text-xl font-bold">
              Pro
            </h2>
            <p className="mt-1 font-display text-3xl font-bold">
              {price} <span className="text-base font-medium text-muted">for {days} days · test mode</span>
            </p>
            <ul className="mt-4 space-y-2 text-sm">
              {PRO.map((f) => (
                <li key={f} className="flex gap-2">
                  <CheckIcon width={16} height={16} className="mt-0.5 shrink-0 text-ok" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
            <div className="mt-5">
              {isPro && plan?.pro_until ? (
                <p className="flex items-center gap-2 text-sm font-semibold text-ok" data-testid="pro-status">
                  <ShieldIcon width={16} height={16} aria-hidden /> Pro is on until {shortDate(plan.pro_until)}
                </p>
              ) : null}
              {LIVE && ready && !user && (
                <Link to="/login?next=/pricing" className={`${primary} inline-block`}>
                  Log in to buy Pro
                </Link>
              )}
              {user && plan && !plan.available && <p className="text-sm text-muted">{plan.reason}</p>}
              {user && plan?.available && (
                <button type="button" onClick={buy} disabled={busy} className={`${primary} ${isPro ? 'mt-3' : ''}`}>
                  {busy
                    ? 'Opening Razorpay…'
                    : isPro
                      ? `Add ${days} more days (${price}, test)`
                      : `Buy Pro (${price}, test)`}
                </button>
              )}
              {payError && (
                <p role="alert" className="mt-3 text-sm text-miss">
                  {payError}
                </p>
              )}
            </div>
          </section>
        </div>

        {isPro && plan && <BrandingForm plan={plan} onSaved={update} />}

        <section className="mt-8 text-sm text-muted" aria-labelledby="how-pay">
          <h2 id="how-pay" className="font-semibold text-ink">
            How a payment is checked
          </h2>
          <p className="mt-1">
            Our server creates the order with Razorpay, so the price can’t be changed in the browser. When you pay,
            Razorpay returns a signature; the server checks it with its secret key (HMAC-SHA256) and only then turns Pro
            on. A cancelled or failed payment changes nothing. Only Razorpay test keys are accepted.
          </p>
        </section>
      </main>
      <Toast message={toast} />
      <SiteFooter />
    </div>
  )
}
