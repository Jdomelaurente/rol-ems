'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, ArrowLeft, ArrowRight, CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock, CircleCheck, CreditCard, Download, ExternalLink, Loader2, Upload, Wallet } from 'lucide-react'
import { badmintonOptions, gameRentals } from '@/lib/data'
import { addBooking, getBookedTimes, isTimeTaken } from '@/lib/bookings'
import ConsentCheckbox from '@/components/legal/ConsentCheckbox'

type Step = 'schedule' | 'details' | 'review' | 'confirm'

const paymentMethods = [
  { id: 'online', label: 'Pay online via PayMongo' },
  { id: 'cash', label: 'Pay at the venue' },
]

const timeSlots = ['7:00 AM', '8:00 AM', '9:00 AM', '10:00 AM', '11:00 AM', '12:00 PM', '1:00 PM', '2:00 PM', '3:00 PM', '4:00 PM', '5:00 PM', '6:00 PM', '7:00 PM', '8:00 PM']

const steps: { key: Step; label: string }[] = [
  { key: 'schedule', label: 'Date & Time' },
  { key: 'details', label: 'Your details' },
  { key: 'review', label: 'Review & pay' },
]

export default function BadmintonBookingForm({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<Step>('schedule')
  const [court, setCourt] = useState(badmintonOptions[0])
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [hours, setHours] = useState(1)
  const [players, setPlayers] = useState(2)
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [email, setEmail] = useState('')
  const [paymentReceiptUrl, setPaymentReceiptUrl] = useState('')
  const [paymentReceiptPreview, setPaymentReceiptPreview] = useState('')
  const [isUploadingReceipt, setIsUploadingReceipt] = useState(false)
  const [receiptUploadError, setReceiptUploadError] = useState('')
  const [receiptFileName, setReceiptFileName] = useState('')
  const [payment, setPayment] = useState('online')
  const [paying, setPaying] = useState(false)
  const [confirmedRef, setConfirmedRef] = useState('')
  const [consent, setConsent] = useState(false)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [timeOpen, setTimeOpen] = useState(false)
  const [viewMonth, setViewMonth] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const facilityKey = `badminton:${court.name}`
  const [bookedTimes, setBookedTimes] = useState<string[]>([])
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [addOns, setAddOns] = useState<Record<string, number>>({})

  useEffect(() => {
    let active = true
    if (!date) {
      setBookedTimes([])
      return
    }
    setLoadingSlots(true)
    getBookedTimes(facilityKey, date)
      .then((times) => {
        if (active) setBookedTimes(times)
      })
      .finally(() => {
        if (active) setLoadingSlots(false)
      })
    return () => {
      active = false
    }
  }, [facilityKey, date])

  const rateNumber = (label: string) => {
    const m = label.match(/₱([\d,]+)/)
    return m ? parseInt(m[1].replace(/,/g, ''), 10) : 0
  }
  const hourlyRate = rateNumber(court.price)
  const gameCost = gameRentals.reduce((sum, g) => sum + g.price * (addOns[g.id] || 0), 0)
  const courtCost = hourlyRate * hours
  const grandTotal = courtCost + gameCost
  const totalPrice = `₱${grandTotal.toLocaleString()} / ${hours} hr${hours > 1 ? 's' : ''}`
  const selectedGames = gameRentals.filter((g) => (addOns[g.id] || 0) > 0)

  const isoDate = (d: Date) => {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  }

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  const monthLabel = viewMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const firstDay = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1)
  const startWeekday = (firstDay.getDay() + 6) % 7
  const daysInMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 0).getDate()
  const cells: (Date | null)[] = []
  for (let i = 0; i < startWeekday; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(viewMonth.getFullYear(), viewMonth.getMonth(), d))

  const shiftMonth = (delta: number) => {
    setViewMonth((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1))
  }

  const pickDate = (d: Date, disabled: boolean) => {
    if (disabled) return
    setDate(isoDate(d))
    setCalendarOpen(false)
  }

  const goNext = () => {
    if (step === 'schedule') setStep('details')
    else if (step === 'details') setStep('review')
  }

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setReceiptUploadError('')

    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
    if (!allowed.includes(file.type.toLowerCase())) {
      setReceiptUploadError('Invalid format. Upload a JPG, JPEG, PNG, or WebP receipt image.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setReceiptUploadError('File size exceeds 5MB limit. Please upload a smaller image.')
      return
    }

    const reader = new FileReader()
    reader.onloadend = () => setPaymentReceiptPreview(reader.result as string)
    reader.readAsDataURL(file)

    setReceiptFileName(file.name)
    setIsUploadingReceipt(true)

    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch('/api/pickleball/upload-receipt', {
        method: 'POST',
        body: formData,
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to upload payment receipt.')
      setPaymentReceiptUrl(data.url)
    } catch (err) {
      setReceiptUploadError(err instanceof Error ? err.message : 'Error uploading receipt. Please try again.')
      setPaymentReceiptUrl('')
      setPaymentReceiptPreview('')
    } finally {
      setIsUploadingReceipt(false)
    }
  }

  const handleRemoveReceipt = () => {
    setPaymentReceiptUrl('')
    setPaymentReceiptPreview('')
    setReceiptFileName('')
    setReceiptUploadError('')
  }

  const persistBooking = async () => {
    const gamesLabel = selectedGames.length > 0 ? ` + ${selectedGames.map((g) => `${g.name}×${addOns[g.id]}`).join(', ')}` : ''
    const label = `Badminton · ${court.name} (${hours} hr${hours > 1 ? 's' : ''})${gamesLabel}`
    const record = await addBooking({
      facility: facilityKey,
      itemName: label,
      date,
      time,
      hours,
      guests: players,
      name,
      contact,
      email,
      validIdUrl: paymentReceiptUrl,
      paymentReceiptUrl,
      amount: grandTotal,
      payment,
    })
    setConfirmedRef(record.reference)
    return record
  }

  const goBack = () => {
    if (step === 'details') setStep('schedule')
    else if (step === 'review') setStep('details')
  }

  const scheduleReady = date && time
  const nameValid = !/[^A-Za-z\s]/.test(name) && name.trim().length > 0
  const contactValid = !/[^\d\s]/.test(contact) && contact.trim().length > 5
  const emailValid = email === '' || /\S+@\S+\.\S+/.test(email)
  const detailsReady =
    nameValid &&
    contactValid &&
    emailValid &&
    (payment !== 'online' || email.trim().length > 0) &&
    !!paymentReceiptUrl &&
    !isUploadingReceipt
  const canNext =
    (step === 'schedule' && !!scheduleReady) ||
    (step === 'details' && detailsReady) ||
    (step === 'review' && consent)

  const doCheckout = async () => {
    setPaying(true)
    let record: any
    try {
      record = await persistBooking()
    } catch (err) {
      setPaying(false)
      const conflict = (err as Error & { conflict?: boolean }).conflict
      if (conflict) {
        alert((err as Error).message || 'This slot is no longer available. Please pick another date or time.')
        setStep('schedule')
        return
      }
      alert((err as Error).message || 'Could not create your booking. Please try again.')
      return
    }

    if (payment === 'cash') {
      setPaying(false)
      setStep('confirm')
      return
    }

    const bookingLabel = `Badminton · ${court.name} (${hours} hr${hours > 1 ? 's' : ''})`
    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          contact,
          email,
          amount: grandTotal,
          description: `ROL-EMS · ${bookingLabel} · ${date} at ${time}`,
          metadata: { reference: record.reference, booking: bookingLabel, date, time, hours, players, paymentReceiptUrl, games: selectedGames.length ? selectedGames.map((g) => `${g.name}:${addOns[g.id]}`).join(', ') : '' },
        }),
      })
      const data = await res.json()
      if (data.checkout_url) {
        if (data.id) localStorage.setItem('paymongo_checkout_session_id', data.id)
        window.location.href = data.checkout_url
        return
      }
      throw new Error(data.error || 'Payment could not start')
    } catch (err) {
      console.error(err)
      const msg = err instanceof Error && err.message ? err.message : 'Something went wrong starting your payment. Please try again.'
      alert(msg)
      setPaying(false)
    }
  }

  const currentIndex = steps.findIndex((s) => s.key === step)

  const reset = () => {
    setStep('schedule')
    setCourt(badmintonOptions[0])
    setDate(''); setTime(''); setHours(1); setPlayers(2); setName(''); setContact(''); setEmail(''); setPayment('online'); setPaying(false); setAddOns({}); handleRemoveReceipt()
  }

  return (
    <div className="mx-auto w-full max-w-2xl bg-[#FDFBF7] text-[#222222] shadow-2xl">
      {step !== 'confirm' && (
        <div className="border-b border-[#222222]/10 px-6 py-5">
          <div className="flex items-center justify-between gap-4">
            {steps.map((s, i) => {
              const isDone = i < currentIndex
              const isActive = i === currentIndex
              return (
                <div key={s.key} className="flex flex-1 items-center gap-2">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] ${
                      isDone || isActive ? 'bg-[#1E5336] text-[#FDFBF7]' : 'border border-[#222222]/20 text-[#6B756B]'
                    }`}
                  >
                    {isDone ? <Check size={12} /> : i + 1}
                  </span>
                  <span className={`hidden text-[10px] uppercase tracking-[0.12em] sm:block ${isActive ? 'font-bold text-[#1E5336]' : isDone ? 'text-[#6B756B]' : 'text-[#6B756B]/60'}`}>
                    {s.label}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="px-6 py-6">
        {step === 'schedule' && (
          <>
            <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728]">Step 1 · Pick your court</p>
            <h2 className="mt-3 font-serif text-3xl tracking-[-0.04em] text-[#1E5336]">Which badminton court?</h2>
            <p className="mt-2 text-xs text-[#6B756B]">Live the game first, then relax with dart, chess, UNO, and other card and board games in the same hall.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {badmintonOptions.map((c) => (
                <button
                  key={c.name}
                  onClick={() => setCourt(c)}
                  className={`p-5 text-left transition ${court.name === c.name ? 'border-2 border-[#1E5336] bg-[#F3F0EC]' : 'border border-[#222222]/15 hover:border-[#1E5336]/40'}`}
                >
                  <div className="flex items-center justify-between">
                    <p className="font-serif text-lg text-[#1E5336]">{c.name}</p>
                    <span className="flex items-center gap-1 text-[9px] uppercase tracking-[0.12em] text-[#1E5336]">
                      <CircleCheck size={12} /> Available
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-4 text-[#6B756B]">{c.detail}</p>
                  <p className="mt-3 text-sm font-bold text-[#1E5336]">{c.price}</p>
                </button>
              ))}
            </div>

            <p className="mt-8 text-xs uppercase tracking-[0.18em] text-[#E1A728]">Step 2 · Date & time</p>
            <h2 className="mt-3 font-serif text-3xl tracking-[-0.04em] text-[#1E5336]">When are you playing?</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="relative block">
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Date</span>
                <button
                  type="button"
                  onClick={() => setCalendarOpen((v) => !v)}
                  className="mt-2 flex w-full items-center justify-between border border-[#222222]/20 bg-transparent px-3 py-3 text-sm outline-none hover:border-[#1E5336]/50"
                >
                  <span className={date ? '' : 'text-[#6B756B]/50'}>{date || 'Select a date'}</span>
                  <CalendarDays size={16} className="text-[#1E5336]" />
                </button>
                {calendarOpen && (
                  <div className="absolute left-0 right-0 top-full z-20 mt-2 border border-[#222222]/15 bg-[#FDFBF7] p-4 shadow-xl">
                    <div className="flex items-center justify-between">
                      <button type="button" onClick={() => shiftMonth(-1)} className="p-1 text-[#6B756B] hover:text-[#1E5336]">
                        <ChevronLeft size={16} />
                      </button>
                      <span className="text-sm font-bold text-[#1E5336]">{monthLabel}</span>
                      <button type="button" onClick={() => shiftMonth(1)} className="p-1 text-[#6B756B] hover:text-[#1E5336]">
                        <ChevronRight size={16} />
                      </button>
                    </div>
                    <div className="mt-3 grid grid-cols-7 gap-1 text-center">
                      {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                        <span key={i} className="pb-1 text-[10px] uppercase text-[#6B756B]">{d}</span>
                      ))}
                      {cells.map((c, i) => {
                        if (!c) return <span key={i} />
                        const iso = isoDate(c)
                        const disabled = c < today
                        const selected = iso === date
                        return (
                          <button
                            key={i}
                            type="button"
                            disabled={disabled}
                            onClick={() => pickDate(c, disabled)}
                            className={`h-8 text-xs transition ${
                              selected
                                ? 'bg-[#1E5336] font-bold text-[#FDFBF7]'
                                : disabled
                                ? 'text-[#6B756B]/30'
                                : 'text-[#222222] hover:bg-[#E1A728] hover:text-[#1E5336]'
                            }`}
                          >
                            {c.getDate()}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
              <div className="relative block">
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Start time</span>
                <button
                  type="button"
                  onClick={() => setTimeOpen((v) => !v)}
                  className="mt-2 flex w-full items-center justify-between border border-[#222222]/20 bg-transparent px-3 py-3 text-sm outline-none hover:border-[#1E5336]/50"
                >
                  <span className={time ? '' : 'text-[#6B756B]/50'}>{time || 'Select a time'}</span>
                  <Clock size={16} className="text-[#1E5336]" />
                </button>
                {timeOpen && (
                  <div className="absolute left-0 right-0 top-full z-20 mt-2 max-h-56 overflow-y-auto border border-[#222222]/15 bg-[#FDFBF7] p-2 shadow-xl">
                    {timeSlots.map((slot) => {
                      const taken = date && !loadingSlots ? isTimeTaken(slot, bookedTimes, hours * 60) : false
                      return (
                        <button
                          key={slot}
                          type="button"
                          disabled={taken}
                          onClick={() => {
                            setTime(slot)
                            setTimeOpen(false)
                          }}
                          className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm transition ${
                            taken
                              ? 'cursor-not-allowed text-[#6B756B]/40 line-through'
                              : time === slot
                              ? 'bg-[#1E5336] font-bold text-[#FDFBF7]'
                              : 'text-[#222222] hover:bg-[#E1A728] hover:text-[#1E5336]'
                          }`}
                        >
                          {slot}
                          {taken && <span className="text-[9px] uppercase tracking-[0.1em] not-italic line-through">Booked</span>}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="block">
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Duration (hours)</span>
                <div className="mt-2 flex items-center gap-3">
                  <button aria-label="Decrease hours" onClick={() => setHours((h) => Math.max(1, h - 1))} className="h-10 w-10 border border-[#222222]/20 text-lg">−</button>
                  <span className="w-10 text-center text-xl font-bold text-[#1E5336]" aria-live="polite">{hours}</span>
                  <button aria-label="Increase hours" onClick={() => setHours((h) => Math.min(4, h + 1))} className="h-10 w-10 border border-[#222222]/20 text-lg">+</button>
                </div>
              </div>
              <div className="block">
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Players</span>
                <div className="mt-2 flex items-center gap-3">
                  <button aria-label="Decrease players" onClick={() => setPlayers((p) => Math.max(2, p - 1))} className="h-10 w-10 border border-[#222222]/20 text-lg">−</button>
                  <span className="w-10 text-center text-xl font-bold text-[#1E5336]" aria-live="polite">{players}</span>
                  <button aria-label="Increase players" onClick={() => setPlayers((p) => Math.min(8, p + 1))} className="h-10 w-10 border border-[#222222]/20 text-lg">+</button>
                </div>
              </div>
            </div>

            <div className="mt-6">
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Add table games (optional)</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {gameRentals.map((g) => {
                  const qty = addOns[g.id] || 0
                  return (
                    <div key={g.id} className={`flex items-center justify-between gap-3 border px-3 py-2.5 text-sm transition ${qty > 0 ? 'border-[#1E5336] bg-[#F3F0EC]' : 'border-[#222222]/15'}`}>
                      <span>
                        <span className="block font-semibold text-[#1E5336]">{g.name}</span>
                        <span className="block text-[10px] text-[#6B756B]">{g.detail}</span>
                        <span className="mt-0.5 block text-[10px] text-[#6B756B]">₱{g.price} · {g.unit}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        <button aria-label={`Remove ${g.name}`} onClick={() => setAddOns((a) => ({ ...a, [g.id]: Math.max(0, qty - 1) }))} className="h-8 w-8 border border-[#222222]/20 text-base">−</button>
                        <span className="w-6 text-center font-bold text-[#1E5336]" aria-live="polite">{qty}</span>
                        <button aria-label={`Add ${g.name}`} onClick={() => setAddOns((a) => ({ ...a, [g.id]: Math.min(5, qty + 1) }))} className="h-8 w-8 border border-[#222222]/20 text-base">+</button>
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </>
        )}

        {step === 'details' && (
          <>
            <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728]">Step 3 · Your details</p>
            <h2 className="mt-3 font-serif text-3xl tracking-[-0.04em] text-[#1E5336]">Who is reserving the court?</h2>
            <div className="mt-6 grid gap-4">
              <label className="block">
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Full name</span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Maria Santos"
                  className={`mt-2 w-full border bg-transparent px-3 py-3 text-sm outline-none placeholder:text-[#6B756B]/50 focus:border-[#1E5336] ${
                    name === '' ? 'border-[#222222]/20' : nameValid ? 'border-green-600' : 'border-red-600'
                  }`}
                />
                {name !== '' && !nameValid && (
                  <span className="mt-1.5 block text-[10px] text-red-600">Letters only — no numbers or symbols.</span>
                )}
              </label>
              <label className="block">
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Contact number</span>
                <input
                  type="tel"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="e.g. 0917 123 4567"
                  className={`mt-2 w-full border bg-transparent px-3 py-3 text-sm outline-none placeholder:text-[#6B756B]/50 focus:border-[#1E5336] ${
                    contact === '' ? 'border-[#222222]/20' : contactValid ? 'border-green-600' : 'border-red-600'
                  }`}
                />
                {contact !== '' && !contactValid && (
                  <span className="mt-1.5 block text-[10px] text-red-600">Numbers only — no letters or symbols.</span>
                )}
              </label>
              <label className="block">
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Email {payment === 'online' ? <span className="normal-case text-red-600">(required for online payment)</span> : <span className="normal-case text-[#6B756B]/60">(optional)</span>}</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. maria@gmail.com"
                  className={`mt-2 w-full border bg-transparent px-3 py-3 text-sm outline-none placeholder:text-[#6B756B]/50 focus:border-[#1E5336] ${
                    email === '' ? 'border-[#222222]/20' : emailValid ? 'border-green-600' : 'border-red-600'
                  }`}
                />
                {email !== '' && !emailValid && (
                  <span className="mt-1.5 block text-[10px] text-red-600">Please enter a valid email address.</span>
                )}
              </label>
            </div>

            {/* Mandatory Payment Receipt Upload */}
            <div className="mt-6 space-y-3 border-2 border-[#1E5336]/30 bg-emerald-50/40 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1E5336]">
                  <CreditCard size={16} /> Upload Payment Receipt *
                </span>
                <span className="rounded bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-rose-700">
                  Strictly Required
                </span>
              </div>
              <p className="text-[11px] text-[#6B756B]">
                Upload a clear screenshot or photo of your payment receipt (e.g. GCash confirmation, Maya transfer, or bank deposit slip). This is mandatory to complete your court booking.
              </p>

              {receiptUploadError && (
                <div className="flex items-center gap-2 rounded border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{receiptUploadError}</span>
                </div>
              )}

              {paymentReceiptPreview || paymentReceiptUrl ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#1E5336]/30 bg-white p-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={paymentReceiptPreview || paymentReceiptUrl}
                      alt="Uploaded Payment Receipt Preview"
                      className="h-16 w-24 rounded border border-[#222222]/20 object-cover"
                    />
                    <div>
                      <span className="flex items-center gap-1.5 text-xs font-bold text-[#1E5336]">
                        <CheckCircle2 size={14} className="text-emerald-600" /> Payment Receipt Attached
                      </span>
                      {receiptFileName && (
                        <p className="max-w-[200px] truncate text-[11px] text-[#6B756B]">{receiptFileName}</p>
                      )}
                      <span className="rounded bg-emerald-100/70 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                        Ready for payment verification
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="cursor-pointer rounded bg-[#1E5336] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-[#153d27]">
                      Replace
                      <input
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,image/webp"
                        onChange={handleReceiptUpload}
                        disabled={isUploadingReceipt}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleRemoveReceipt}
                      disabled={isUploadingReceipt}
                      className="rounded border border-rose-300 bg-white px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-rose-700 hover:bg-rose-50"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded border-2 border-dashed border-[#1E5336]/40 bg-white p-6 text-center">
                  {isUploadingReceipt ? (
                    <span className="flex items-center justify-center gap-2 text-xs font-bold text-[#1E5336]">
                      <Loader2 size={18} className="animate-spin" /> Uploading receipt...
                    </span>
                  ) : (
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded bg-[#1E5336] px-4 py-2 text-[10px] font-bold uppercase tracking-[0.14em] text-white transition hover:bg-[#153d27]">
                      <Upload size={14} /> Upload Payment Receipt
                      <input
                        type="file"
                        accept="image/jpeg,image/jpg,image/png,image/webp"
                        onChange={handleReceiptUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                  <p className="mt-2 text-[10px] text-[#6B756B]">JPG, JPEG, PNG, or WebP · Max 5MB</p>
                </div>
              )}

              {!paymentReceiptUrl && !isUploadingReceipt && (
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
                  <AlertCircle size={13} className="shrink-0 text-amber-600" />
                  Payment receipt upload is strictly required to continue.
                </p>
              )}
            </div>
          </>
        )}

        {step === 'review' && (
          <>
            <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728]">Step 4 · Review & payment</p>
            <h2 className="mt-3 font-serif text-3xl tracking-[-0.04em] text-[#1E5336]">Almost there.</h2>
            <div className="mt-6 divide-y divide-[#222222]/10 border border-[#222222]/15">
              <div className="flex justify-between px-4 py-3 text-sm">
                <span className="text-[#6B756B]">Court</span>
                <span>{court.name}</span>
              </div>
              <div className="flex justify-between px-4 py-3 text-sm">
                <span className="text-[#6B756B]">Date & time</span>
                <span>{date} · {time}</span>
              </div>
              <div className="flex justify-between px-4 py-3 text-sm">
                <span className="text-[#6B756B]">Duration</span>
                <span>{hours} hr{hours > 1 ? 's' : ''}</span>
              </div>
              <div className="flex justify-between px-4 py-3 text-sm">
                <span className="text-[#6B756B]">Players</span>
                <span>{players}</span>
              </div>
              <div className="flex justify-between px-4 py-3 text-sm">
                <span className="text-[#6B756B]">Reserved by</span>
                <span>{name} · {contact}</span>
              </div>
              <div className="flex justify-between px-4 py-3 text-sm">
                <span className="text-[#6B756B]">Email</span>
                <span>{email || '—'}</span>
              </div>
              <div className="flex items-center justify-between px-4 py-3 text-sm">
                <span className="text-[#6B756B]">Payment Receipt</span>
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
                  <CheckCircle2 size={13} /> Receipt Attached
                </span>
              </div>
              {selectedGames.map((g) => (
                <div key={g.id} className="flex justify-between px-4 py-3 text-sm">
                  <span className="text-[#6B756B]">Game rental · {g.name} ×{addOns[g.id]}</span>
                  <span>₱{(g.price * (addOns[g.id] || 0)).toLocaleString()}</span>
                </div>
              ))}
              <div className="flex justify-between px-4 py-3 text-sm">
                <span className="text-[#6B756B]">Total</span>
                <span className="font-bold text-[#1E5336]">{totalPrice}</span>
              </div>
            </div>
            <div className="mt-6">
              <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Payment method</span>
              <div className="mt-2 flex flex-col gap-2">
                {paymentMethods.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setPayment(m.id)}
                    className={`flex w-full items-center justify-between border px-4 py-3 text-left text-sm transition ${payment === m.id ? 'border-[#1E5336] bg-[#F3F0EC] text-[#1E5336]' : 'border-[#222222]/20 text-[#6B756B] hover:border-[#1E5336]/40'}`}
                  >
                    <span className="flex items-center gap-2.5">
                      {m.id === 'online' ? <Wallet size={16} /> : <span className="h-4 w-4 rounded-full border border-current" />}
                      {m.label}
                    </span>
                    <span className={`h-3 w-3 rounded-full border border-current ${payment === m.id ? 'bg-current' : ''}`} />
                  </button>
                ))}
              </div>
              {payment === 'online' && (
                <p className="mt-2 text-[10px] text-[#6B756B]">
                  Choose Card (ATM/debit/credit), GCash, Maya, or QR Ph on PayMongo&apos;s secure checkout page.
                </p>
              )}
            </div>
            <ConsentCheckbox id="badminton-consent" agreed={consent} onChange={setConsent} />
          </>
        )}

        {step === 'confirm' && (
          <div className="flex flex-col items-center py-8 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#1E5336] text-[#FDFBF7]">
              <Check size={26} />
            </span>
            <h2 className="mt-5 font-serif text-3xl tracking-[-0.04em] text-[#1E5336]">Court reserved</h2>
            <p className="mt-3 max-w-sm text-sm leading-6 text-[#6B756B]">
              {court.name} is on hold for {date} at {time}. A confirmation and receipt have been sent — and the dart, chess, UNO, and card and board games are all open for you after the match.
            </p>
            <div className="mt-6 w-full max-w-sm border border-[#222222]/15 p-4 text-left text-sm">
              <div className="flex justify-between py-1"><span className="text-[#6B756B]">Reference</span><span className="font-bold text-[#1E5336]">{confirmedRef}</span></div>
              <div className="flex justify-between py-1"><span className="text-[#6B756B]">Court</span><span>{court.name}</span></div>
              <div className="flex justify-between py-1"><span className="text-[#6B756B]">Date</span><span>{date} · {time}</span></div>
              <div className="flex justify-between py-1"><span className="text-[#6B756B]">Players</span><span>{players}</span></div>
              {selectedGames.map((g) => (
                <div key={g.id} className="flex justify-between py-1"><span className="text-[#6B756B]">{g.name} ×{addOns[g.id]}</span><span>₱{(g.price * (addOns[g.id] || 0)).toLocaleString()}</span></div>
              ))}
              <div className="flex justify-between py-1"><span className="text-[#6B756B]">Payment</span><span>{payment === 'online' ? 'Online (PayMongo)' : 'Pay at the venue'}</span></div>
              <div className="flex justify-between border-t border-[#222222]/15 pt-2 mt-2"><span className="text-[#6B756B]">Total</span><span className="font-bold text-[#1E5336]">{totalPrice}</span></div>
            </div>
          </div>
        )}
      </div>

      {step !== 'confirm' && (
        <div className="flex items-center justify-between border-t border-[#222222]/10 px-6 py-5">
          {step !== 'schedule' ? (
            <button onClick={goBack} className="flex items-center gap-2 text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">
              <ArrowLeft size={14} /> Back
            </button>
          ) : <span />}
          <button
            onClick={canNext ? (step === 'review' ? doCheckout : goNext) : undefined}
            disabled={!canNext || paying}
            className={`flex items-center gap-2 px-6 py-3 text-[10px] uppercase tracking-[0.16em] transition ${canNext && !paying ? 'bg-[#1E5336] text-[#FDFBF7] hover:bg-[#153d27]' : 'cursor-not-allowed bg-[#222222]/10 text-[#6B756B]'}`}
          >
            {paying ? (
              <><Loader2 size={14} className="animate-spin" /> Starting payment…</>
            ) : step === 'review' ? (
              payment === 'online' ? 'Pay now' : 'Confirm & book'
            ) : (
              <>Continue <ArrowRight size={14} /></>
            )}
          </button>
        </div>
      )}

      {step === 'confirm' && (
        <div className="flex flex-wrap items-center justify-center gap-3 border-t border-[#222222]/10 px-6 py-5">
          <a
            href={`/api/receipt/pdf?ref=${encodeURIComponent(confirmedRef)}&download=1`}
            download={`ROL-EMS-${confirmedRef}.pdf`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 bg-[#1E5336] px-5 py-3 text-[10px] uppercase tracking-[0.16em] text-[#FDFBF7] transition hover:bg-[#153d27]"
          >
            <Download size={13} />
            Download receipt (PDF)
          </a>
          <a
            href={`/booking/receipt?ref=${encodeURIComponent(confirmedRef)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 border border-[#1E5336] px-5 py-3 text-[10px] uppercase tracking-[0.16em] text-[#1E5336] transition hover:bg-[#1E5336] hover:text-[#FDFBF7]"
          >
            <ExternalLink size={13} />
            View receipt
          </a>
          <button
            onClick={() => {
              reset()
              onDone()
            }}
            className="border border-[#222222]/20 px-5 py-3 text-[10px] uppercase tracking-[0.16em] text-[#6B756B] transition hover:border-[#222222]/50 hover:text-[#222222]"
          >
            Done
          </button>
        </div>
      )}
    </div>
  )
}