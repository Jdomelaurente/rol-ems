import { NextRequest, NextResponse } from 'next/server'
import { requireApiAuth } from '@/lib/auth/rbac'
import { isValidOrigin } from '@/lib/auth/auth-service'

export async function POST(req: NextRequest) {
  if (!isValidOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }
  const auth = await requireApiAuth()
  if (!auth.ok) return auth.response

  const body = await req.json()
  const { name, contact, email, amount, description, metadata, cancelUrl, successUrl } = body

  if (!amount || amount <= 0) {
    return NextResponse.json({ error: 'Invalid amount' }, { status: 400 })
  }

  const secret = process.env.PAYMONGO_SECRET_KEY
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
  const reference = metadata?.reference || `RC-${Math.floor(100000 + Math.random() * 900000)}`

  const cancelPath = typeof cancelUrl === 'string' && cancelUrl.startsWith('/') ? cancelUrl : '/#facilities'
  const successPath = typeof successUrl === 'string' && successUrl.startsWith('/') ? successUrl : '/payment/success'

  // If PayMongo secret is missing or placeholder, provide a simulated checkout response for local testing
  if (!secret || secret.includes('your_paymongo_secret_key')) {
    console.warn('PAYMONGO_SECRET_KEY is missing or placeholder. Redirecting to simulated payment success page.')
    return NextResponse.json({
      checkout_url: `${siteUrl}${successPath}?ref=${encodeURIComponent(reference)}&demo=true`,
      id: `cs_simulated_${Date.now()}`,
    })
  }

  const mergedMetadata = {
    ...(metadata || {}),
    reference,
    userId: auth.userId,
    description: description || 'ROL-EMS booking',
    ...(email ? { email } : {}),
  }

  const payload = {
    data: {
      attributes: {
        billing: {
          name,
          email: email || undefined,
          phone: contact || undefined,
        },
        line_items: [
          {
            currency: 'PHP',
            amount: Math.round(amount * 100),
            description: description || 'ROL-EMS booking',
            name: description || 'ROL-EMS booking',
            quantity: 1,
          },
        ],
        payment_method_types: ['gcash', 'paymaya', 'card', 'grab_pay', 'qrph'],
        success_url: `${siteUrl}${successPath}`,
        cancel_url: `${siteUrl}${cancelPath}`,
        metadata: mergedMetadata,
      },
    },
  }

  try {
    const res = await fetch('https://api.paymongo.com/v1/checkout_sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${Buffer.from(`${secret}:`).toString('base64')}`,
      },
      body: JSON.stringify(payload),
    })

    const data = await res.json()

    if (!res.ok) {
      console.error('PayMongo error:', JSON.stringify(data))
      // In development mode, fallback to simulated checkout if API key fails
      if (process.env.NODE_ENV !== 'production') {
        return NextResponse.json({
          checkout_url: `${siteUrl}${successPath}?ref=${encodeURIComponent(reference)}&demo=true`,
          id: `cs_simulated_${Date.now()}`,
        })
      }
      return NextResponse.json({ error: data?.errors?.[0]?.detail || 'Payment could not be started' }, { status: res.status })
    }

    const checkoutUrl = data?.data?.attributes?.checkout_url
    if (!checkoutUrl) {
      return NextResponse.json({ error: 'Payment session was not created' }, { status: 500 })
    }

    return NextResponse.json({ checkout_url: checkoutUrl, id: data?.data?.id })
  } catch (err) {
    console.error('Checkout route error:', err)
    if (process.env.NODE_ENV !== 'production') {
      return NextResponse.json({
        checkout_url: `${siteUrl}${successPath}?ref=${encodeURIComponent(reference)}&demo=true`,
        id: `cs_simulated_${Date.now()}`,
      })
    }
    return NextResponse.json({ error: 'Payment service unavailable' }, { status: 500 })
  }
}
