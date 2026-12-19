'use client'

import React, { useId } from 'react'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  helperText?: string
  rightSlot?: React.ReactNode
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, helperText, rightSlot, id, className = '', ...props },
  ref
) {
  const generatedId = useId()
  const inputId = id || generatedId
  const errorId = `${inputId}-error`

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#6B756B]"
        >
          {label}
          {props.required ? ' *' : ''}
        </label>
      )}
      <div className="relative">
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className={`w-full border bg-white px-3.5 py-2.5 text-sm text-[#222222] placeholder:text-[#6B756B]/60 outline-none transition ${
            rightSlot ? 'pr-10' : ''
          } ${
            error
              ? 'border-rose-500 focus:border-rose-700'
              : 'border-[#222222]/20 focus:border-[#1E5336]'
          } ${className}`}
          {...props}
        />
        {rightSlot && (
          <div className="absolute inset-y-0 right-2 flex items-center">{rightSlot}</div>
        )}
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
})
