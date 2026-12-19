'use client'

import React from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export interface DataTableColumn<T> {
  key: string
  header: string
  align?: 'left' | 'center' | 'right'
  render: (row: T) => React.ReactNode
}

export function DataTable<T extends { id?: string | number }>({
  columns,
  rows,
  emptyMessage = 'No records found.',
  page,
  totalPages,
  onPageChange,
}: {
  columns: DataTableColumn<T>[]
  rows: T[]
  emptyMessage?: string
  page?: number
  totalPages?: number
  onPageChange?: (nextPage: number) => void
}) {
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto border border-[#222222]/15 bg-white">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#222222]/15 bg-[#F3F0EC] text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B756B]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`p-3 ${
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                      ? 'text-center'
                      : 'text-left'
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#222222]/10">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="p-8 text-center text-[#6B756B]">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => (
                <tr key={row.id ?? idx} className="hover:bg-[#FDFBF7] transition">
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`p-3 ${
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                          ? 'text-center'
                          : 'text-left'
                      }`}
                    >
                      {col.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {page !== undefined && totalPages !== undefined && totalPages > 1 && onPageChange && (
        <div className="flex items-center justify-between text-xs text-[#6B756B]">
          <span>
            Page <strong className="text-[#222222]">{page}</strong> of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="inline-flex items-center gap-1 border border-[#222222]/20 bg-white px-2.5 py-1 disabled:opacity-40"
            >
              <ChevronLeft size={13} /> Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              className="inline-flex items-center gap-1 border border-[#222222]/20 bg-white px-2.5 py-1 disabled:opacity-40"
            >
              Next <ChevronRight size={13} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
