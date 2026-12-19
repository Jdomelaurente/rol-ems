import nodemailer from 'nodemailer'

export async function sendTransactionalEmail(params: {
  to: string
  subject: string
  html: string
  text?: string
}): Promise<{ delivered: boolean; mode: 'smtp' | 'console' }> {
  const host = process.env.SMTP_HOST
  const user = process.env.SMTP_USER
  const pass = process.env.SMTP_PASS
  const from = process.env.SMTP_FROM || user || 'no-reply@rol-ems.local'

  const isConfigured =
    Boolean(host && user && pass) &&
    !String(user).includes('your_email') &&
    !String(pass).includes('your_gmail')

  if (!isConfigured) {
    console.info(`[DEV MAIL] To: ${params.to} | Subject: ${params.subject}`)
    return { delivered: true, mode: 'console' }
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT || 587) === 465,
      auth: { user, pass },
    })

    await transporter.sendMail({
      from,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
    })
    return { delivered: true, mode: 'smtp' }
  } catch (err) {
    console.warn('Transactional email send failed (non-fatal fallback logged):', err)
    return { delivered: false, mode: 'console' }
  }
}

export function getSiteBaseUrl(request?: Request): string {
  if (process.env.NEXT_PUBLIC_SITE_URL && !process.env.NEXT_PUBLIC_SITE_URL.includes('your_')) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '')
  }
  if (request) {
    try {
      const url = new URL(request.url)
      return `${url.protocol}//${url.host}`
    } catch {
      // ignore
    }
  }
  return 'http://localhost:3000'
}
