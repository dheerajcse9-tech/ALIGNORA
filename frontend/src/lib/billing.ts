// FR-43: Free and Pro plans, bought with Razorpay in TEST MODE (no real money). Mirrors backend/app/payments.py.
// The server makes the order and checks Razorpay's signature; this page only opens Razorpay's own checkout window,
// so card and UPI details never pass through our server.
import { createContext, useContext, useEffect, useState } from 'react'
import { apiCall, LIVE } from './api'
import type { User } from './account'

export interface Branding {
  name?: string | null
  logo?: string | null // a data: URL (PNG, JPEG or WebP)
}

export interface Plan {
  available: boolean
  reason: string
  test_mode: true
  price: number // paise
  currency: string
  days: number
  key_id: string
  plan: 'free' | 'pro' | null // null = not signed in
  pro_until: string | null
  branding: Branding | null
}

export interface Order {
  order_id: string
  amount: number
  currency: string
  key_id: string
}

export interface PaidResult {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}

export const billing = {
  plan: () => apiCall<Plan>('/api/billing'),
  order: () => apiCall<Order>('/api/billing/order', { method: 'POST' }),
  verify: (paid: PaidResult) => apiCall<Plan>('/api/billing/verify', { method: 'POST', body: JSON.stringify(paid) }),
  saveBranding: (b: Branding) => apiCall<Plan>('/api/billing/branding', { method: 'POST', body: JSON.stringify(b) }),
}

/** ₹499 from 49900 paise. */
export function rupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

/** Razorpay's test values, shown on the page so anyone can try it (test mode: nothing is charged). */
export const TEST_PAYMENT = {
  upi: 'success@razorpay',
  card: '5267 3181 8797 5449',
  docs: 'https://razorpay.com/docs/payments/payments/test-card-details/',
}

/** Only a data: image we accept is ever put in an <img>; anything else shows no logo. */
export function safeLogo(logo: string | null | undefined): string | null {
  return logo && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(logo) ? logo : null
}

/** The branding to show, or null: needs Pro and at least a name or a logo. */
export function activeBranding(plan: Plan | null): Branding | null {
  if (!plan || plan.plan !== 'pro' || !plan.branding) return null
  const name = plan.branding.name?.trim() || null
  const logo = safeLogo(plan.branding.logo)
  return name || logo ? { name, logo } : null
}

// ---------- Razorpay's checkout window ----------
interface RazorpayOptions {
  key: string
  order_id: string
  amount: number
  currency: string
  name: string
  description: string
  handler: (r: PaidResult) => void
  modal: { ondismiss: () => void }
  theme: { color: string }
}
interface RazorpayInstance {
  open: () => void
  on: (event: 'payment.failed', cb: (r: { error?: { description?: string } }) => void) => void
}
declare global {
  interface Window {
    Razorpay?: new (o: RazorpayOptions) => RazorpayInstance
  }
}

const CHECKOUT_JS = 'https://checkout.razorpay.com/v1/checkout.js'
let loading: Promise<void> | null = null

/** Loads Razorpay's script only when someone presses "Buy", never on other pages. */
export function loadCheckout(): Promise<void> {
  if (window.Razorpay) return Promise.resolve()
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = CHECKOUT_JS
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      loading = null
      s.remove()
      reject(new Error('Razorpay’s checkout could not be loaded. Check your connection and try again.'))
    }
    document.head.appendChild(s)
  })
  return loading
}

export type CheckoutResult =
  | { kind: 'paid'; paid: PaidResult }
  | { kind: 'cancelled' }
  | { kind: 'failed'; message: string }

/** Opens the checkout for a server-made order. Resolves when the person pays, closes it, or the payment fails. */
export async function openCheckout(order: Order): Promise<CheckoutResult> {
  await loadCheckout()
  const Razorpay = window.Razorpay
  if (!Razorpay) throw new Error('Razorpay’s checkout could not be loaded.')
  return new Promise((resolve) => {
    let done = false
    const finish = (r: CheckoutResult) => {
      if (!done) {
        done = true
        resolve(r)
      }
    }
    const rzp = new Razorpay({
      key: order.key_id,
      order_id: order.order_id,
      amount: order.amount,
      currency: order.currency,
      name: 'ALIGNORA',
      description: 'Pro for 30 days (test mode)',
      handler: (paid) => finish({ kind: 'paid', paid }),
      modal: { ondismiss: () => finish({ kind: 'cancelled' }) },
      theme: { color: '#3d40d4' },
    })
    rzp.on('payment.failed', (r) =>
      finish({ kind: 'failed', message: r.error?.description || 'The payment failed. Nothing was charged.' }),
    )
    rzp.open()
  })
}

// ---------- the business name and logo on documents ----------
/** Which branding a document shows. Shared pages set the freelancer's; the app sets the signed-in user's. */
export const BrandingContext = createContext<Branding | null>(null)
export const useBranding = () => useContext(BrandingContext)

let mine: { user: string; plan: Promise<Plan | null> } | null = null

/** The signed-in user's own branding (one request per page load), or null. */
export function useMyBranding(user: User | null): Branding | null {
  const [branding, setBranding] = useState<Branding | null>(null)
  useEffect(() => {
    if (!LIVE || !user) return
    if (mine?.user !== user.id) mine = { user: user.id, plan: billing.plan().catch(() => null) }
    let live = true
    mine.plan.then((p) => live && setBranding(activeBranding(p)))
    return () => {
      live = false
    }
  }, [user])
  return user ? branding : null
}

/** After buying Pro or saving the branding, the next document shows it at once. */
export function rememberPlan(user: User, plan: Plan): void {
  mine = { user: user.id, plan: Promise.resolve(plan) }
}
