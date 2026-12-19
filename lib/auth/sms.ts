export interface SmsSendResult {
  ok: boolean
  provider: string
  messageId?: string
  devCodeExposed?: boolean
  error?: string
}

export interface SmsProvider {
  readonly name: string
  sendOtpSms(params: {
    toE164: string
    code: string
    purpose: string
  }): Promise<SmsSendResult>
}

/**
 * Validates and normalizes an E.164 international phone number.
 * Example: "+639171234567"
 */
export function normalizeE164Phone(raw: string): string | null {
  if (!raw || typeof raw !== 'string') return null
  const stripped = raw.replace(/[\s()-]/g, '').trim()
  if (!/^\+[1-9]\d{7,14}$/.test(stripped)) {
    return null
  }
  return stripped
}

class SemaphoreSmsProvider implements SmsProvider {
  readonly name = 'semaphore'

  async sendOtpSms(params: { toE164: string; code: string; purpose: string }): Promise<SmsSendResult> {
    const apiKey = process.env.SEMAPHORE_API_KEY
    if (!apiKey) {
      return { ok: false, provider: this.name, error: 'SEMAPHORE_API_KEY is missing.' }
    }

    const senderName = process.env.SEMAPHORE_SENDER_NAME || 'ROL-EMS'
    const message = `Your ROL-EMS verification code is ${params.code}. It expires in 5 minutes. Never share this code.`

    try {
      const res = await fetch('https://api.semaphore.co/api/v4/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apikey: apiKey,
          number: params.toE164,
          message,
          sendername: senderName,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        return {
          ok: false,
          provider: this.name,
          error: (data && data.message) || `Semaphore API HTTP ${res.status}`,
        }
      }
      const messageId = Array.isArray(data) && data[0]?.message_id ? String(data[0].message_id) : undefined
      return { ok: true, provider: this.name, messageId }
    } catch {
      return { ok: false, provider: this.name, error: 'Failed to reach Semaphore SMS gateway.' }
    }
  }
}

class TwilioSmsProvider implements SmsProvider {
  readonly name = 'twilio'

  async sendOtpSms(params: { toE164: string; code: string; purpose: string }): Promise<SmsSendResult> {
    const sid = process.env.TWILIO_ACCOUNT_SID
    const authToken = process.env.TWILIO_AUTH_TOKEN
    const fromPhone = process.env.TWILIO_PHONE_NUMBER

    if (!sid || !authToken || !fromPhone) {
      return { ok: false, provider: this.name, error: 'Twilio environment credentials are incomplete.' }
    }

    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`
    const form = new URLSearchParams({
      To: params.toE164,
      From: fromPhone,
      Body: `Your ROL-EMS verification code is ${params.code}. Valid for 5 minutes.`,
    })

    const basicAuth = Buffer.from(`${sid}:${authToken}`).toString('base64')

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        return {
          ok: false,
          provider: this.name,
          error: (data && data.message) || `Twilio API HTTP ${res.status}`,
        }
      }
      return { ok: true, provider: this.name, messageId: data?.sid }
    } catch {
      return { ok: false, provider: this.name, error: 'Failed to reach Twilio SMS gateway.' }
    }
  }
}

class ConsoleSmsProvider implements SmsProvider {
  readonly name = 'console'

  async sendOtpSms(params: { toE164: string; code: string; purpose: string }): Promise<SmsSendResult> {
    const maskedPhone =
      params.toE164.length > 6
        ? `${params.toE164.slice(0, 4)}****${params.toE164.slice(-3)}`
        : params.toE164
    if (process.env.NODE_ENV !== 'production') {
      console.info(`[SMS:${this.name}] purpose=${params.purpose} to=${maskedPhone} code=${params.code}`)
    } else {
      console.info(`[SMS:${this.name}] purpose=${params.purpose} to=${maskedPhone} (dispatched)`)
    }
    return {
      ok: true,
      provider: this.name,
      messageId: `dev_${Date.now().toString(36)}`,
      devCodeExposed: process.env.NODE_ENV !== 'production',
    }
  }
}

export function getSmsProvider(): SmsProvider {
  const configured = (process.env.SMS_PROVIDER || 'console').trim().toLowerCase()
  if (configured === 'semaphore' && process.env.SEMAPHORE_API_KEY) {
    return new SemaphoreSmsProvider()
  }
  if (
    configured === 'twilio' &&
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_PHONE_NUMBER
  ) {
    return new TwilioSmsProvider()
  }
  return new ConsoleSmsProvider()
}
