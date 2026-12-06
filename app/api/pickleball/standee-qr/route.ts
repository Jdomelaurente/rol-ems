import { NextRequest, NextResponse } from 'next/server'
import QRCode from 'qrcode'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const origin = (req.nextUrl.origin || process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
  const target = `${origin}/pickleball/booking?src=qr`

  try {
    const svg = await QRCode.toString(target, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#1E5336', light: '#FFFFFF' },
    })

    return new NextResponse(svg, {
      headers: {
        'Content-Type': 'image/svg+xml',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      },
    })
  } catch (error) {
    console.error('Pickleball standee QR generation failed:', error)
    return NextResponse.json({ error: 'Could not generate QR code' }, { status: 500 })
  }
}
