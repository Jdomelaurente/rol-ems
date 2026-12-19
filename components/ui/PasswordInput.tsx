'use client'

import React, { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Input, type InputProps } from './Input'

export function evaluateClientPasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4
  label: 'Weak' | 'Fair' | 'Good' | 'Strong'
} {
  let score = 0
  if (password.length >= 8) score++
  if (password.length >= 12) score++
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++
  if (/\d/.test(password) && /[^a-zA-Z0-9]/.test(password)) score++
  const common = ['password123', '12345678', 'qwerty123', 'admin123', 'password']
  if (common.includes(password.toLowerCase().trim())) score = Math.min(score, 1)
  const clamped = Math.max(0, Math.min(4, score)) as 0 | 1 | 2 | 3 | 4
  const label = clamped <= 1 ? 'Weak' : clamped === 2 ? 'Fair' : clamped === 3 ? 'Good' : 'Strong'
  return { score: clamped, label }
}

export interface PasswordInputProps extends Omit<InputProps, 'type' | 'rightSlot'> {
  showStrengthMeter?: boolean
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput({ showStrengthMeter = false, value = '', ...props }, ref) {
    const [visible, setVisible] = useState(false)
    const strVal = typeof value === 'string' ? value : ''
    const strength = showStrengthMeter ? evaluateClientPasswordStrength(strVal) : null

    const barColor =
      !strength || strength.score <= 1
        ? 'bg-rose-500'
        : strength.score === 2
        ? 'bg-amber-500'
        : strength.score === 3
        ? 'bg-sky-600'
        : 'bg-emerald-600'

    return (
      <div className="space-y-1.5">
        <Input
          ref={ref}
          type={visible ? 'text' : 'password'}
          value={value}
          rightSlot={
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? 'Hide password' : 'Show password'}
              className="p-1 text-[#6B756B] hover:text-[#1E5336]"
            >
              {visible ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          }
          {...props}
        />

        {showStrengthMeter && strVal.length > 0 && strength && (
          <div className="space-y-1">
            <div className="grid grid-cols-4 gap-1">
              {[1, 2, 3, 4].map((step) => (
                <div
                  key={step}
                  className={`h-1.5 rounded-xs transition-colors ${
                    strength.score >= step ? barColor : 'bg-[#222222]/10'
                  }`}
                />
              ))}
            </div>
            <p className="text-[11px] text-[#6B756B]">
              Password strength:{' '}
              <span className="font-bold text-[#1E5336]">{strength.label}</span> (min 8 chars, avoid common passwords)
            </p>
          </div>
        )}
      </div>
    )
  }
)
