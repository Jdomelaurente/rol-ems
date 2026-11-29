import { NextRequest, NextResponse } from 'next/server'
import {
  createCheckoutSession,
  paymongoConfigured,
} from '@/lib/paymongo'

export const runtime = 'nodejs'

/**
 * Start an online booking payment.
 *
 * Guests are sent to PayMongo Hosted Checkout, where they choose between card
 * (credit/debit/ATM), GCash, Maya, and QR Ph. Card details never touch our
 * server. The booking reference travels in metadata so the webhook and the
 * success page can confirm the same booking exactly once.
 */
export async function POST(req: NextRequest) {
  const body = await req.json()
  const { name, contact, email, amount, description, metadata, successUrl, cancelUrl } = body

  if (!amount || amount <= 0) {
    return NextResponse.json({ error: 'Invalid amount' }, { status: 400 })
  }

  // The narrowest of the enabled e-wallet limits is PHP 100,000 per transaction.
  if (amount > 100000) {
    return NextResponse.json(
      { error: 'Online payments are limited to ₱100,000 per transaction.' },
      { status: 400 },
    )
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
  const reference = metadata?.reference || `RC-${Math.floor(100000 + Math.random() * 900000)}`
  const successPath =
    typeof successUrl === 'string' && successUrl.startsWith('/') ? successUrl : '/payment/success'
  const cancelPath =
    typeof cancelUrl === 'string' && cancelUrl.startsWith('/')
      ? cancelUrl
      : String(metadata?.facility || '').startsWith('pickleball:')
        ? '/pickleball/booking'
        : '/'

  const success = new URL(successPath, siteUrl)
  success.searchParams.set('ref', reference)
  const cancel = new URL(cancelPath, siteUrl)

  // Local/demo mode: skip PayMongo and land on the simulated success page.
  if (!paymongoConfigured()) {
    console.warn('PAYMONGO_SECRET_KEY is missing or placeholder. Redirecting to simulated payment success page.')
    success.searchParams.set('demo', 'true')
    return NextResponse.json({
      checkout_url: success.toString(),
      id: `cs_simulated_${Date.now()}`,
    })
  }

  try {
    const session = await createCheckoutSession({
      amount: Math.round(amount * 100),
      description: description || 'ROL-EMS booking',
      reference,
      name,
      email,
      contact,
      metadata,
      successUrl: success.toString(),
      cancelUrl: cancel.toString(),
    })

    const checkoutUrl = session?.attributes?.checkout_url
    if (!checkoutUrl) {
      return NextResponse.json({ error: 'Payment session was not created' }, { status: 500 })
    }

    return NextResponse.json({ checkout_url: checkoutUrl, id: session.id })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Payment service unavailable'
    const status = (err as Error & { status?: number }).status || 502
    console.error('Checkout route error:', err)

    // In development, fall back to the simulated flow so the UI stays testable.
    if (process.env.NODE_ENV !== 'production') {
      success.searchParams.set('demo', 'true')
      return NextResponse.json({
        checkout_url: success.toString(),
        id: `cs_simulated_${Date.now()}`,
      })
    }

    return NextResponse.json({ error: message }, { status })
  }
}
