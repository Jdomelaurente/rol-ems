/**
 * Shared Design System Tokens — ROL-EMS × REBAR
 * Single source of truth for palette, typography, radii, and badge rarities.
 */

export const THEME_TOKENS = {
  colors: {
    canvas: '#F3F0EC',
    surface: '#FDFBF7',
    primary: '#1E5336',
    primaryHover: '#153b26',
    accent: '#E1A728',
    ink: '#222222',
    muted: '#6B756B',
    danger: '#B91C1C',
    success: '#15803D',
    warning: '#B45309',
  },
  rarityStyles: {
    Common: {
      border: 'border-[#6B756B]/30',
      bg: 'bg-[#6B756B]/10',
      text: 'text-[#4B554B]',
    },
    Rare: {
      border: 'border-teal-600/35',
      bg: 'bg-teal-50',
      text: 'text-teal-800',
    },
    Epic: {
      border: 'border-sky-600/40',
      bg: 'bg-sky-50',
      text: 'text-sky-800',
    },
    Legendary: {
      border: 'border-[#E1A728]/60',
      bg: 'bg-[#E1A728]/15',
      text: 'text-[#8F6408]',
    },
  },
} as const
