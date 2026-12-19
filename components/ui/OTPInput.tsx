'use client'

import React, { useRef } from 'react'

export interface OTPInputProps {
  value: string
  onChange: (code: string) => void
  length?: number
  disabled?: boolean
  error?: string
}

export function OTPInput({
  value,
  onChange,
  length = 6,
  disabled = false,
  error,
}: OTPInputProps) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([])
  const chars = Array.from({ length }, (_, idx) => value[idx] || '')

  const focusBox = (idx: number) => {
    const clamped = Math.max(0, Math.min(length - 1, idx))
    inputsRef.current[clamped]?.focus()
    inputsRef.current[clamped]?.select()
  }

  const handleBoxChange = (idx: number, raw: string) => {
    const digits = raw.replace(/\D/g, '')
    if (!digits) {
      const next = [...chars]
      next[idx] = ''
      onChange(next.join(''))
      return
    }

    if (digits.length > 1) {
      const next = [...chars]
      for (let i = 0; i < digits.length && idx + i < length; i++) {
        next[idx + i] = digits[i]
      }
      onChange(next.join(''))
      focusBox(Math.min(length - 1, idx + digits.length))
      return
    }

    const next = [...chars]
    next[idx] = digits
    onChange(next.join(''))
    if (idx < length - 1) focusBox(idx + 1)
  }

  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (chars[idx]) {
        const next = [...chars]
        next[idx] = ''
        onChange(next.join(''))
      } else if (idx > 0) {
        const next = [...chars]
        next[idx - 1] = ''
        onChange(next.join(''))
        focusBox(idx - 1)
      }
      e.preventDefault()
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      focusBox(idx - 1)
      e.preventDefault()
    } else if (e.key === 'ArrowRight' && idx < length - 1) {
      focusBox(idx + 1)
      e.preventDefault()
    }
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault()
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length)
    if (!pasted) return
    const next = Array.from({ length }, (_, i) => pasted[i] || '')
    onChange(next.join(''))
    focusBox(Math.min(length - 1, pasted.length - 1))
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-center gap-2 sm:gap-3" role="group" aria-label="6-digit verification code">
        {chars.map((char, idx) => (
          <input
            key={idx}
            ref={(el) => {
              inputsRef.current[idx] = el
            }}
            type="text"
            inputMode="numeric"
            autoComplete={idx === 0 ? 'one-time-code' : 'off'}
            maxLength={1}
            disabled={disabled}
            aria-label={`Digit ${idx + 1} of ${length}`}
            value={char}
            onChange={(e) => handleBoxChange(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onPaste={handlePaste}
            className={`h-12 w-10 sm:w-12 border bg-white text-center font-mono text-lg font-bold text-[#1E5336] outline-none transition ${
              error
                ? 'border-rose-500 focus:border-rose-700'
                : 'border-[#222222]/25 focus:border-[#1E5336]'
            }`}
          />
        ))}
      </div>
      {error && (
        <p role="alert" className="text-center text-[11px] font-medium text-rose-700">
          {error}
        </p>
      )}
    </div>
  )
}
