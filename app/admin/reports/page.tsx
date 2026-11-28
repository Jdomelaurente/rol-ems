'use client'

import React, { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import {
  FileText,
  ArrowLeft,
  DollarSign,
  CreditCard,
  Search,
  Download,
  Calendar,
  Filter,
  CheckCircle2,
  Clock,
  Printer,
} from 'lucide-react'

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
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pb-16">
      {/* Subheader */}
      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-8 print:hidden">
        <div className="mx-auto max-w-7xl">
          <Link
            href="/admin/dashboard"
            className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#1E5336] hover:underline mb-2"
          >
            <ArrowLeft size={14} /> Back to Dashboard
          </Link>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-[#E1A728]">Financial & Operational Reports</p>
              <h1 className="mt-1 font-serif text-4xl text-[#1E5336]">Transactions & Analytics</h1>
              <p className="mt-1 text-xs text-[#6B756B]">
                Review verified booking receipts, paddle rentals income, cash collections, and export revenue statements.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleExportCsv}
                className="bg-white border border-[#1E5336] text-[#1E5336] px-4 py-3 text-xs font-bold uppercase tracking-wider hover:bg-emerald-50 transition flex items-center gap-2 shadow-sm rounded-sm"
              >
                <Download size={16} /> Export CSV
              </button>
              <button
                onClick={handlePrint}
                className="bg-[#1E5336] text-white px-5 py-3 text-xs font-bold uppercase tracking-wider hover:bg-[#153b26] transition flex items-center gap-2 shadow-sm rounded-sm"
              >
                <Printer size={16} /> Print Statement
              </button>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-6 py-8">
        {/* KPI Cards */}
        <div className="mb-8 grid gap-4 sm:grid-cols-4">
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Total Verified Revenue</p>
            <p className="mt-2 font-serif text-3xl text-[#1E5336]">₱{totalRevenue.toLocaleString()}</p>
            <p className="mt-1 text-xs text-[#6B756B]">Confirmed payments received</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Pending Verification</p>
            <p className="mt-2 font-serif text-3xl text-[#E1A728]">₱{pendingRevenue.toLocaleString()}</p>
            <p className="mt-1 text-xs text-[#6B756B]">Awaiting counter or online check</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Cash at Counter</p>
            <p className="mt-2 font-serif text-3xl text-emerald-800">₱{cashTotal.toLocaleString()}</p>
            <p className="mt-1 text-xs text-[#6B756B]">On-site physical payments</p>
          </div>

          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-sm">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Online Collections</p>
            <p className="mt-2 font-serif text-3xl text-blue-800">₱{onlineTotal.toLocaleString()}</p>
            <p className="mt-1 text-xs text-[#6B756B]">PayMongo, GCash, and Maya</p>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#FDFBF7] p-4 border border-[#222222]/15 shadow-sm print:hidden">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 text-[#6B756B]" size={16} />
            <input
              type="text"
              placeholder="Search by reference, customer name, or details..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white border border-[#222222]/20 pl-9 pr-4 py-2 text-xs outline-none focus:border-[#1E5336]"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="border border-[#222222]/20 bg-white px-3 py-2 text-xs font-bold text-[#6B756B] outline-none"
            >
              <option value="All">All Categories</option>
              <option value="court_booking">Court Bookings</option>
              <option value="paddle_rental">Paddle Rentals</option>
              <option value="tournament_fee">Tournament Registrations</option>
            </select>

            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="border border-[#222222]/20 bg-white px-3 py-2 text-xs font-bold text-[#6B756B] outline-none"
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
        <div className="border border-[#222222]/15 bg-[#FDFBF7] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[#222222]/10 flex items-center justify-between">
            <h2 className="font-serif text-2xl text-[#1E5336]">Transaction Records</h2>
            <span className="text-[10px] uppercase tracking-[0.14em] font-bold text-[#6B756B]">
              Showing {filtered.length} entries
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#222222]/10 bg-[#F3F0EC] text-[#6B756B] uppercase font-bold tracking-wider">
                <tr>
                  <th className="p-4">Reference Code</th>
                  <th className="p-4">Date</th>
                  <th className="p-4">Customer Name</th>
                  <th className="p-4">Category</th>
                  <th className="p-4">Description</th>
                  <th className="p-4">Payment Method</th>
                  <th className="p-4 text-center">Status</th>
                  <th className="p-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222222]/10">
                {filtered.map((tx, idx) => (
                  <tr key={tx.id || idx} className="hover:bg-amber-50/20">
                    <td className="p-4 font-mono font-bold text-[#1E5336]">{tx.reference}</td>
                    <td className="p-4 text-[#6B756B]">
                      {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString() : 'Today'}
                    </td>
                    <td className="p-4 font-semibold text-[#222222]">{tx.customerName}</td>
                    <td className="p-4">
                      <span className="border border-[#222222]/20 px-2 py-0.5 text-[9px] uppercase font-bold text-[#6B756B] rounded">
                        {tx.type === 'court_booking' ? 'Court' : tx.type === 'paddle_rental' ? 'Paddle' : tx.type}
                      </span>
                    </td>
                    <td className="p-4 max-w-[200px] truncate text-[#6B756B]">{tx.description}</td>
                    <td className="p-4 font-bold text-[#222222] uppercase text-[10px]">
                      {tx.paymentMethod}
                    </td>
                    <td className="p-4 text-center">
                      <span className={`px-2 py-0.5 text-[9px] font-bold uppercase rounded ${
                        tx.paymentStatus === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {tx.paymentStatus}
                      </span>
                    </td>
                    <td className="p-4 text-right font-mono font-bold text-[#1E5336]">
                      ₱{tx.amount?.toLocaleString() || 0}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
