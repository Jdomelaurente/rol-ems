'use client'

import React, { useId } from 'react'

const COUNTRY_CODES = [
  { code: '+63', label: 'PH (+63)' },
  { code: '+1', label: 'US (+1)' },
  { code: '+65', label: 'SG (+65)' },
  { code: '+81', label: 'JP (+81)' },
  { code: '+61', label: 'AU (+61)' },
  { code: '+44', label: 'UK (+44)' },
  { code: '+82', label: 'KR (+82)' },
]

export function toE164(countryCode: string, nationalNumber: string): string {
  let digits = nationalNumber.replace(/\D/g, '')
  if (countryCode === '+63' && digits.startsWith('0')) {
    digits = digits.slice(1)
  }
  return digits ? `${countryCode}${digits}` : ''
}

export interface PhoneInputProps {
  label?: string
  countryCode?: string
  onCountryCodeChange?: (code: string) => void
  value: string
  onChange: (value: string) => void
  error?: string
  helperText?: string
  required?: boolean
  disabled?: boolean
  placeholder?: string
}

export function PhoneInput({
  label = 'Mobile Number',
  countryCode = '+63',
  onCountryCodeChange,
  value,
  onChange,
  error,
  helperText,
  required,
  disabled,
  placeholder = '917 123 4567',
}: PhoneInputProps) {
  const inputId = useId()
  const errorId = `${inputId}-error`

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]"
        >
          {label}
          {required ? ' *' : ''}
        </label>
      )}
      <div className="flex gap-2">
        <select
          aria-label="Country code"
          value={countryCode}
          disabled={disabled}
          onChange={(e) => onCountryCodeChange?.(e.target.value)}
          className="border border-[#222222]/20 bg-white px-2.5 py-2.5 text-xs font-bold text-[#1E5336] outline-none focus:border-[#1E5336]"
        >
          {COUNTRY_CODES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </select>
        <input
          id={inputId}
          type="tel"
          inputMode="numeric"
          required={required}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\d\s-]/g, ''))}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`flex-1 min-w-0 border bg-white px-3.5 py-2.5 text-sm text-[#222222] outline-none transition ${
            error ? 'border-rose-500 focus:border-rose-700' : 'border-[#222222]/20 focus:border-[#1E5336]'
          }`}
        />
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-[11px] font-medium text-rose-700">
          {error}
        </p>
      ) : helperText ? (
        <p className="text-[11px] text-[#6B756B]">{helperText}</p>
      ) : null}
    </div>
  )
}
