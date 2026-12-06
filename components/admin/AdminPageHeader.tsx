import type { ReactNode } from 'react'

export const adminPrimaryButton =
  'inline-flex items-center gap-2 bg-[#1E5336] px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#FDFBF7] transition hover:bg-[#153d27] disabled:opacity-60'

export const adminOutlineButton =
  'inline-flex items-center gap-2 border border-[#1E5336] px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#1E5336] transition hover:bg-[#1E5336] hover:text-[#FDFBF7] disabled:opacity-60'

export const adminSecondaryButton =
  'inline-flex items-center gap-2 border border-[#222222]/20 px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B756B] transition hover:border-[#1E5336] hover:text-[#1E5336] disabled:opacity-60'

type AdminPageHeaderProps = {
  eyebrow: string
  title: string
  description?: string
  actions?: ReactNode
}

export default function AdminPageHeader({
  eyebrow,
  title,
  description,
  actions,
}: AdminPageHeaderProps) {
  return (
    <section className="border-b border-[#222222]/10 bg-[#FDFBF7] px-6 py-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728]">{eyebrow}</p>
          <h1 className="mt-1 font-serif text-4xl text-[#1E5336]">{title}</h1>
          {description && (
            <p className="mt-2 max-w-xl text-xs leading-5 text-[#6B756B]">{description}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </section>
  )
}
