'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { usePickleball } from '@/context/PickleballContext'
import { Search, Download, Printer } from 'lucide-react'
import AdminPageHeader, { adminOutlineButton, adminPrimaryButton } from '@/components/admin/AdminPageHeader'

export default function AdminReportsPage() {
  const { reservations, paddleRentals, tournaments } = usePickleball()
  const [transactions, setTransactions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [methodFilter, setMethodFilter] = useState('All')

  useEffect(() => {
    let mounted = true
    fetch('/api/pickleball/transactions')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (mounted) {
          setTransactions(Array.isArray(data) ? data : [])
          setLoading(false)
        }
      })
      .catch(() => {
        if (mounted) setLoading(false)
      })

    return () => {
      mounted = false
    }
  }, [reservations, paddleRentals])

  // Aggregate Metrics
  const totalRevenue = useMemo(() => {
    const courtRev = reservations
      .filter((r) => r.paymentStatus === 'paid' && r.bookingStatus !== 'cancelled')
      .reduce((sum, r) => sum + r.total, 0)

    const paddleRev = paddleRentals
      .filter((r) => r.status === 'Active' || r.status === 'Returned')
      .reduce((sum, r) => sum + (r.totalPrice ?? r.totalFee ?? 0), 0)

    return courtRev + paddleRev
  }, [reservations, paddleRentals])

  const pendingRevenue = useMemo(() => {
    return reservations
      .filter((r) => r.paymentStatus === 'pending' && r.bookingStatus !== 'cancelled')
      .reduce((sum, r) => sum + r.total, 0)
  }, [reservations])

  const cashTotal = useMemo(() => {
    return reservations
      .filter((r) => r.paymentStatus === 'paid' && r.paymentMethod.toLowerCase().includes('venue'))
      .reduce((sum, r) => sum + r.total, 0)
  }, [reservations])

  const onlineTotal = useMemo(() => {
    return reservations
      .filter((r) => r.paymentStatus === 'paid' && !r.paymentMethod.toLowerCase().includes('venue'))
      .reduce((sum, r) => sum + r.total, 0)
  }, [reservations])

  const filtered = useMemo(() => {
    return transactions.filter((tx) => {
      const matchSearch =
        tx.reference?.toLowerCase().includes(search.toLowerCase()) ||
        tx.customerName?.toLowerCase().includes(search.toLowerCase()) ||
        tx.description?.toLowerCase().includes(search.toLowerCase())

      const matchType = typeFilter === 'All' || tx.type === typeFilter
      const matchMethod = methodFilter === 'All' || tx.paymentMethod?.toLowerCase() === methodFilter.toLowerCase()

      return matchSearch && matchType && matchMethod
    })
  }, [transactions, search, typeFilter, methodFilter])

  const handlePrint = () => {
    window.print()
  }

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      alert('No transactions to export')
      return
    }
    const headers = ['Reference', 'Date', 'Type', 'Customer', 'Amount', 'Payment Method', 'Status']
    const rows = filtered.map((tx: any) => [
      tx.reference,
      tx.date || tx.createdAt,
      tx.type,
      tx.customerName,
      tx.amount,
      tx.paymentMethod,
      tx.paymentStatus,
    ])
    const csvContent = [headers.join(','), ...rows.map((e: any[]) => e.join(','))].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    link.setAttribute('download', `Pickleball_Transactions_${new Date().toISOString().split('T')[0]}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] pb-16 text-[#222222]">
      <div className="print:hidden">
        <AdminPageHeader
          eyebrow="Financial & Operational Reports"
          title="Transactions & analytics"
          description="Review verified booking receipts, paddle rentals income, cash collections, and export revenue statements."
          actions={
            <>
              <button onClick={handleExportCsv} className={adminOutlineButton}>
                <Download size={14} /> Export CSV
              </button>
              <button onClick={handlePrint} className={adminPrimaryButton}>
                <Printer size={14} /> Print Statement
              </button>
            </>
          }
        />
      </div>

      <div className="mx-auto max-w-7xl px-6 py-8">
        {/* KPI Cards */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Total Verified Revenue</p>
            <p className="mt-2 font-serif text-3xl text-[#1E5336]">₱{totalRevenue.toLocaleString()}</p>
            <p className="mt-1 text-xs text-[#6B756B]">Confirmed payments received</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Pending Verification</p>
            <p className="mt-2 font-serif text-3xl text-[#E1A728]">₱{pendingRevenue.toLocaleString()}</p>
            <p className="mt-1 text-xs text-[#6B756B]">Awaiting counter or online check</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Cash at Counter</p>
            <p className="mt-2 font-serif text-3xl text-[#1E5336]">₱{cashTotal.toLocaleString()}</p>
            <p className="mt-1 text-xs text-[#6B756B]">On-site physical payments</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Online Collections</p>
            <p className="mt-2 font-serif text-3xl text-[#222222]">₱{onlineTotal.toLocaleString()}</p>
            <p className="mt-1 text-xs text-[#6B756B]">PayMongo, GCash, and Maya</p>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="mb-6 flex flex-col gap-4 border border-[#222222]/15 bg-[#FDFBF7] p-4 print:hidden sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 text-[#6B756B]" size={16} />
            <input
              type="text"
              placeholder="Search by reference, customer name, or details..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full border border-[#222222]/20 bg-[#FDFBF7] py-2 pl-9 pr-4 text-xs outline-none focus:border-[#1E5336]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs font-bold uppercase tracking-[0.08em] text-[#6B756B] outline-none focus:border-[#1E5336]"
            >
              <option value="All">All Categories</option>
              <option value="court_booking">Court Bookings</option>
              <option value="paddle_rental">Paddle Rentals</option>
              <option value="tournament_fee">Tournament Registrations</option>
            </select>

            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs font-bold uppercase tracking-[0.08em] text-[#6B756B] outline-none focus:border-[#1E5336]"
            >
              <option value="All">All Methods</option>
              <option value="cash">Cash / Pay at Venue</option>
              <option value="online">Online / PayMongo</option>
              <option value="gcash">GCash</option>
              <option value="maya">Maya</option>
            </select>
          </div>
        </div>

        {/* Transactions Table */}
        <div className="overflow-hidden border border-[#222222]/15 bg-[#FDFBF7]">
          <div className="flex items-center justify-between gap-3 border-b border-[#222222]/10 p-4">
            <h2 className="font-serif text-2xl text-[#1E5336]">Transaction records</h2>
            <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#6B756B]">
              Showing {filtered.length} entries
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="border-b border-[#222222]/10 bg-[#F3F0EC]/60 text-[10px] uppercase tracking-[0.12em] text-[#6B756B]">
                <tr>
                  <th className="px-4 py-3">Reference Code</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Customer Name</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Payment Method</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222222]/10">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-[#6B756B]">
                      No transactions match the current filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map((tx, idx) => (
                    <tr key={tx.id || idx} className="align-top hover:bg-[#F3F0EC]/50">
                      <td className="px-4 py-3 font-mono font-bold text-[#1E5336]">{tx.reference}</td>
                      <td className="px-4 py-3 text-[#6B756B]">
                        {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString() : 'Today'}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#222222]">{tx.customerName}</td>
                      <td className="px-4 py-3">
                        <span className="inline-block border border-[#222222]/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] text-[#6B756B]">
                          {tx.type === 'court_booking' ? 'Court' : tx.type === 'paddle_rental' ? 'Paddle' : tx.type}
                        </span>
                      </td>
                      <td className="max-w-[220px] truncate px-4 py-3 text-[#6B756B]">{tx.description}</td>
                      <td className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.08em] text-[#222222]">
                        {tx.paymentMethod}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-block border px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.1em] ${
                          tx.paymentStatus === 'completed'
                            ? 'border-[#1E5336]/30 bg-[#1E5336]/10 text-[#1E5336]'
                            : 'border-[#E1A728]/50 bg-[#E1A728]/10 text-[#8a6412]'
                        }`}>
                          {tx.paymentStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#1E5336]">
                        ₱{tx.amount?.toLocaleString() || 0}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
