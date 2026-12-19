'use client'

import React from 'react'

export interface SocialLoginButtonProps {
  provider: 'google' | 'facebook'
  label?: string
  onClick: () => void
  disabled?: boolean
}

export function SocialLoginButton({
  provider,
  label,
  onClick,
  disabled = false,
}: SocialLoginButtonProps) {
  const isGoogle = provider === 'google'
  const text = label || (isGoogle ? 'Continue with Google' : 'Continue with Facebook')

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center justify-center gap-2.5 border border-[#222222]/20 bg-white px-4 py-2.5 text-xs font-bold text-[#222222] hover:border-[#1E5336] hover:bg-[#F3F0EC] disabled:opacity-50 cursor-pointer transition"
    >
      {isGoogle ? (
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.6 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.8 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.5 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z" />
        </svg>
      ) : (
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#1877F2" d="M22 12.1C22 6.5 17.5 2 12 2S2 6.5 2 12.1c0 5 3.7 9.2 8.4 9.9v-7H7.9v-2.9h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.5h-1.3c-1.2 0-1.6.8-1.6 1.6v1.9h2.8L15.9 15h-2.3v7c4.7-.7 8.4-4.9 8.4-9.9z" />
        </svg>
      )}
      <span>{text}</span>
    </button>
  )
}
