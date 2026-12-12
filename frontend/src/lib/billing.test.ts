import { describe, expect, it } from 'vitest'
import { activeBranding, rupees, safeLogo, type Plan } from './billing'

const PNG = 'data:image/png;base64,iVBORw0KGgo='

function plan(over: Partial<Plan> = {}): Plan {
  return {
    available: true,
    reason: '',
    test_mode: true,
    price: 49900,
    currency: 'INR',
    days: 30,
    key_id: 'rzp_test_x',
    plan: 'pro',
    pro_until: '2027-01-11T00:00:00Z',
    branding: { name: 'Asha Studio', logo: PNG },
    ...over,
  }
}

describe('billing (FR-43)', () => {
  it('shows the price in rupees from paise', () => {
    expect(rupees(49900)).toBe('₹499')
    expect(rupees(150000)).toBe('₹1,500')
  })

  it('puts only a PNG, JPEG or WebP data image in a logo', () => {
    expect(safeLogo(PNG)).toBe(PNG)
    expect(safeLogo('data:image/jpeg;base64,/9j/4A==')).not.toBeNull()
    expect(safeLogo('data:image/svg+xml;base64,PHN2Zz4=')).toBeNull() // SVG can carry script
    expect(safeLogo('https://example.com/logo.png')).toBeNull()
    expect(safeLogo('javascript:alert(1)')).toBeNull()
    expect(safeLogo(PNG + '"><script>')).toBeNull()
    expect(safeLogo(null)).toBeNull()
  })

  it('shows branding only on Pro, and only with a name or a logo', () => {
    expect(activeBranding(plan())).toEqual({ name: 'Asha Studio', logo: PNG })
    expect(activeBranding(plan({ plan: 'free' }))).toBeNull()
    expect(activeBranding(plan({ plan: null }))).toBeNull()
    expect(activeBranding(null)).toBeNull()
    expect(activeBranding(plan({ branding: { name: '  ', logo: null } }))).toBeNull()
    expect(activeBranding(plan({ branding: { name: null, logo: 'data:image/svg+xml;base64,x' } }))).toBeNull()
    expect(activeBranding(plan({ branding: { name: ' Asha ', logo: null } }))).toEqual({ name: 'Asha', logo: null })
  })
})
