'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { usePickleball } from '@/context/PickleballContext'
import { Paddle, PaddleRental, PaddleStatus, PaddleType, PaddleCondition } from '@/lib/data'
import { Disc, Plus, Edit, Trash2, CheckCircle, AlertTriangle, ExternalLink, Loader2 } from 'lucide-react'
import AdminPageHeader, {
  adminOutlineButton,
  adminPrimaryButton,
  adminSecondaryButton,
} from '@/components/admin/AdminPageHeader'

export default function AdminPaddleManagementPage() {
  const {
    paddles,
    paddleRentals,
    addPaddle,
    updatePaddle,
    deletePaddle,
    returnPaddleRental,
    updatePaddleRentalStatus,
  } = usePickleball()

  const [activeTab, setActiveTab] = useState<'inventory' | 'rentals' | 'maintenance'>('inventory')
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [editingPaddle, setEditingPaddle] = useState<Paddle | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [returningRentalId, setReturningRentalId] = useState<string | null>(null)

  // Form State
  const [name, setName] = useState('')
  const [brand, setBrand] = useState('')
  const [model, setModel] = useState('')
  const [type, setType] = useState<PaddleType>('Control')
  const [price, setPrice] = useState(150)
  const [totalQuantity, setTotalQuantity] = useState(3)
  const [condition, setCondition] = useState<PaddleCondition>('Excellent')
  const [availability, setAvailability] = useState<PaddleStatus>('Available')
  const [notes, setNotes] = useState('')

  const handleOpenAdd = () => {
    setEditingPaddle(null)
    setName('')
    setBrand('')
    setModel('')
    setType('Control')
    setPrice(150)
    setTotalQuantity(3)
    setCondition('Excellent')
    setAvailability('Available')
    setNotes('')
    setIsAddModalOpen(true)
  }

  const handleOpenEdit = (paddle: Paddle) => {
    setEditingPaddle(paddle)
    setName(paddle.name)
    setBrand(paddle.brand)
    setModel(paddle.model)
    setType(paddle.type)
    setPrice(paddle.price)
    setTotalQuantity(paddle.totalQuantity)
    setCondition(paddle.condition)
    setAvailability(paddle.availability)
    setNotes(paddle.notes || '')
    setIsAddModalOpen(true)
  }

  const handleSavePaddle = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !brand.trim()) return

    if (editingPaddle) {
      updatePaddle(editingPaddle.id, {
        name,
        brand,
        model,
        type,
        price,
        totalQuantity,
        quantityAvailable: availability === 'Available' ? Math.min(totalQuantity, editingPaddle.quantityAvailable || 1) : 0,
        condition,
        availability,
        notes,
      })
      setFeedback({
        type: 'success',
        message: `Paddle "${name}" updated successfully! Changes immediately synced to database and live user display.`,
      })
    } else {
      addPaddle({
        name,
        brand,
        model,
        type,
        price,
        availability,
        quantityAvailable: availability === 'Available' ? totalQuantity : 0,
        totalQuantity,
        rentalDuration: '2 Hours / Session',
        condition,
        notes,
      })
      setFeedback({
        type: 'success',
        message: `New paddle "${name}" added to catalog! Immediately visible on user display and booking options.`,
      })
    }

    setIsAddModalOpen(false)
  }

  const handleDeletePaddle = (paddle: Paddle) => {
    if (confirm(`Are you sure you want to delete "${paddle.name}"? This will permanently remove it from database and user display.`)) {
      deletePaddle(paddle.id)
      setFeedback({
        type: 'success',
        message: `Paddle "${paddle.name}" deleted from inventory and user display.`,
      })
    }
  }

  const handleReturnRental = async (rental: PaddleRental) => {
    if (returningRentalId) return
    setReturningRentalId(rental.id)
    try {
      await returnPaddleRental(rental.id)
      setFeedback({
        type: 'success',
        message: `Rental #${rental.id} (${rental.paddleName} · ${rental.renterName}) marked as Returned! Stock quantity restored on user display.`,
      })
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: `Failed to return rental #${rental.id}: ${err.message || 'Unknown error'}`,
      })
    } finally {
      setReturningRentalId(null)
    }
  }

  const handleRestoreFromMaintenance = (paddle: Paddle) => {
    updatePaddle(paddle.id, {
      availability: 'Available',
      quantityAvailable: paddle.totalQuantity,
    })
    setFeedback({
      type: 'success',
      message: `Paddle "${paddle.name}" restored to Available with ${paddle.totalQuantity} units in stock. Live on user display!`,
    })
  }

  const getStatusBadge = (status: PaddleStatus) => {
    switch (status) {
      case 'Available':
        return 'border-[#1E5336]/30 bg-[#1E5336]/10 text-[#1E5336]'
      case 'Rented':
        return 'border-[#E1A728]/50 bg-[#E1A728]/10 text-[#8a6412]'
      case 'Reserved':
        return 'border-[#222222]/15 bg-[#FDFBF7] text-[#6B756B]'
      case 'Unavailable':
        return 'border-[#222222]/15 bg-[#FDFBF7] text-[#6B756B]'
      case 'Under Maintenance':
        return 'border-rose-500/30 bg-rose-50 text-rose-700'
    }
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] pb-16 text-[#222222]">
      <AdminPageHeader
        eyebrow="Pro shop · Equipment"
        title="Shop paddle rental"
        description="Manage paddle inventory, active rentals, and maintenance status synced to the public shop."
        actions={
          <>
            <Link
              href="/pickleball/shop?tab=rentals"
              target="_blank"
              className={adminOutlineButton}
            >
              View user display
              <ExternalLink size={13} />
            </Link>
            <button onClick={handleOpenAdd} className={adminPrimaryButton}>
              <Plus size={14} /> Add new paddle
            </button>
          </>
        }
      />

      <div className="mx-auto max-w-7xl px-6 py-8">
        {feedback && (
          <div className={`mb-6 flex items-center justify-between border px-4 py-3 text-xs ${
            feedback.type === 'success'
              ? 'border-[#1E5336]/30 bg-[#1E5336]/10 text-[#1E5336]'
              : 'border-rose-500/30 bg-rose-50 text-rose-700'
          }`}>
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? <CheckCircle size={16} className="shrink-0" /> : <AlertTriangle size={16} className="shrink-0" />}
              <span>{feedback.message}</span>
            </div>
            <button onClick={() => setFeedback(null)} className="ml-4 font-bold text-[#6B756B] hover:text-[#222222]">✕</button>
          </div>
        )}
        {/* Navigation Tabs */}
        <div className="mb-6 flex flex-wrap gap-2">
          {[
            { key: 'inventory', label: `Paddle Inventory (${paddles.length})` },
            { key: 'rentals', label: `Active Rentals (${paddleRentals.filter((r) => r.status === 'Active' || r.status === 'Reserved').length})` },
            { key: 'maintenance', label: `Under Maintenance (${paddles.filter((p) => p.availability === 'Under Maintenance' || p.availability === 'Unavailable').length})` },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`flex items-center gap-2 border px-3.5 py-2 text-[10px] font-bold uppercase tracking-[0.12em] transition ${
                activeTab === tab.key
                  ? 'border-[#1E5336] bg-[#1E5336] text-[#FDFBF7]'
                  : 'border-[#222222]/15 bg-[#FDFBF7] text-[#6B756B] hover:border-[#1E5336] hover:text-[#1E5336]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* INVENTORY TAB */}
        {activeTab === 'inventory' && (
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <h2 className="font-serif text-xl text-[#1E5336]">Master Paddle Catalog</h2>
              <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Update status, pricing, stock quantity & condition</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#222222]/10 bg-[#F3F0EC]/60 text-[10px] uppercase tracking-[0.12em] text-[#6B756B]">
                  <tr>
                    <th className="p-3">Paddle Name</th>
                    <th className="p-3">Brand / Model</th>
                    <th className="p-3">Type</th>
                    <th className="p-3 text-right">Price</th>
                    <th className="p-3 text-center">Stock</th>
                    <th className="p-3 text-center">Status</th>
                    <th className="p-3 text-center">Condition</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222222]/10">
                  {paddles.map((paddle) => (
                    <tr key={paddle.id} className="transition hover:bg-[#F3F0EC]/50">
                      <td className="p-3 font-bold text-[#1E5336]">
                        <div className="flex items-center gap-2">
                          <Disc size={15} className="text-[#E1A728]" />
                          <span>{paddle.name}</span>
                        </div>
                      </td>
                      <td className="p-3 text-[#222222]">{paddle.brand} ({paddle.model})</td>
                      <td className="p-3">
                        <span className="inline-block border border-[#222222]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#6B756B]">
                          {paddle.type}
                        </span>
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-[#1E5336]">₱{paddle.price}</td>
                      <td className="p-3 text-center font-bold">
                        {paddle.quantityAvailable} / {paddle.totalQuantity}
                      </td>
                      <td className="p-3 text-center">
                        <select
                          value={paddle.availability}
                          onChange={(e) => {
                            const newStatus = e.target.value as PaddleStatus
                            const newQty = newStatus === 'Available' ? paddle.totalQuantity : 0
                            updatePaddle(paddle.id, {
                              availability: newStatus,
                              quantityAvailable: newQty,
                            })
                            setFeedback({
                              type: 'success',
                              message: `"${paddle.name}" status changed to "${newStatus}" (Stock: ${newQty}/${paddle.totalQuantity}). Instantly synced to user display!`,
                            })
                          }}
                          className={`cursor-pointer border px-2 py-1 text-[10px] font-bold uppercase tracking-[0.1em] outline-none ${getStatusBadge(paddle.availability)}`}
                        >
                          <option value="Available">Available</option>
                          <option value="Rented">Rented</option>
                          <option value="Reserved">Reserved</option>
                          <option value="Unavailable">Unavailable</option>
                          <option value="Under Maintenance">Under Maintenance</option>
                        </select>
                      </td>
                      <td className="p-3 text-center text-[#6B756B]">{paddle.condition}</td>
                      <td className="p-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleOpenEdit(paddle)}
                            className="border border-[#1E5336]/30 p-1.5 text-[#1E5336] transition hover:bg-[#1E5336] hover:text-[#FDFBF7]"
                            title="Edit Paddle"
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            onClick={() => handleDeletePaddle(paddle)}
                            className="border border-rose-500/40 p-1.5 text-rose-700 transition hover:bg-rose-700 hover:text-white"
                            title="Delete Paddle"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ACTIVE RENTALS TAB */}
        {activeTab === 'rentals' && (
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <h2 className="font-serif text-xl text-[#1E5336]">Current Equipment Rentals Log</h2>
              <span className="text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">Track rented paddles & process returns</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#222222]/10 bg-[#F3F0EC]/60 text-[10px] uppercase tracking-[0.12em] text-[#6B756B]">
                  <tr>
                    <th className="p-3">Ref ID</th>
                    <th className="p-3">Paddle Name</th>
                    <th className="p-3">Renter Name</th>
                    <th className="p-3">Attached Session / Booking</th>
                    <th className="p-3">Duration</th>
                    <th className="p-3">Payment</th>
                    <th className="p-3">Rental Status</th>
                    <th className="p-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222222]/10">
                  {paddleRentals.map((rental) => (
                    <tr key={rental.id} className="transition hover:bg-[#F3F0EC]/50">
                      <td className="p-3 font-mono font-bold text-[#1E5336]">{rental.id}</td>
                      <td className="p-3 font-bold text-[#222222]">{rental.paddleName}</td>
                      <td className="p-3 text-[#1E5336]">
                        {rental.renterName}
                        {rental.renterContact && <span className="block text-[10px] text-[#6B756B]">{rental.renterContact}</span>}
                      </td>
                      <td className="p-3 text-[#6B756B]">
                        <span className="block font-bold text-[#222222]">{rental.attachedToType}</span>
                        {rental.courtOrSession || rental.attachedToId || 'N/A'}
                      </td>
                      <td className="p-3 text-[#222222]">{rental.duration}</td>
                      <td className="p-3">
                        <span className={`inline-block border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] ${
                          rental.paymentStatus === 'paid'
                            ? 'border-[#1E5336]/30 bg-[#1E5336]/10 text-[#1E5336]'
                            : 'border-[#E1A728]/50 bg-[#E1A728]/10 text-[#8a6412]'
                        }`}>
                          ₱{rental.totalPrice} ({rental.paymentMethod})
                        </span>
                      </td>
                      <td className="p-3">
                        <span className={`inline-block border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.1em] ${
                          rental.status === 'Active'
                            ? 'border-[#E1A728]/50 bg-[#E1A728]/10 text-[#8a6412]'
                            : rental.status === 'Returned'
                            ? 'border-[#1E5336]/30 bg-[#1E5336]/10 text-[#1E5336]'
                            : 'border-[#222222]/15 text-[#6B756B]'
                        }`}>
                          {rental.status}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        {rental.status !== 'Returned' ? (
                          <button
                            type="button"
                            disabled={returningRentalId === rental.id}
                            onClick={() => handleReturnRental(rental)}
                            className="inline-flex items-center justify-center gap-1.5 bg-[#1E5336] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#FDFBF7] transition hover:bg-[#153d27] disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {returningRentalId === rental.id ? (
                              <>
                                <Loader2 size={12} className="animate-spin" />
                                <span>Returning…</span>
                              </>
                            ) : (
                              <span>Mark Returned</span>
                            )}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.1em] text-[#1E5336]">
                            <CheckCircle size={12} /> Returned ✓
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MAINTENANCE & DAMAGED TAB */}
        {activeTab === 'maintenance' && (
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6">
            <div className="mb-4 flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <h2 className="font-serif text-xl text-[#1E5336]">Damaged & Maintenance Equipment Log</h2>
                <p className="text-xs leading-5 text-[#6B756B]">Paddles flagged for repair, grip replacement, or replacement</p>
              </div>
            </div>

            <div className="space-y-4">
              {paddles
                .filter((p) => p.availability === 'Under Maintenance' || p.availability === 'Unavailable')
                .map((paddle) => (
                  <div
                    key={paddle.id}
                    className="flex flex-col justify-between gap-4 border border-rose-500/30 bg-rose-50/40 p-4 sm:flex-row sm:items-center"
                  >
                    <div className="flex items-start gap-3">
                      <AlertTriangle size={24} className="mt-1 shrink-0 text-rose-600" />
                      <div>
                        <h4 className="font-serif text-lg font-bold text-rose-950">{paddle.name}</h4>
                        <p className="text-xs text-rose-800">{paddle.brand} · Model: {paddle.model} · Condition: {paddle.condition}</p>
                        <p className="mt-1 text-xs italic text-[#555]">Notes: "{paddle.notes || 'Scheduled for inspection'}"</p>
                      </div>
                    </div>
                    <button
                      onClick={() => handleRestoreFromMaintenance(paddle)}
                      className="shrink-0 bg-[#1E5336] px-4 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#FDFBF7] transition hover:bg-[#153d27]"
                    >
                      Restore to Available
                    </button>
                  </div>
                ))}

              {paddles.filter((p) => p.availability === 'Under Maintenance' || p.availability === 'Unavailable').length === 0 && (
                <div className="py-12 text-center text-[#6B756B]">
                  <CheckCircle size={36} className="mx-auto mb-2 text-[#1E5336]" />
                  <p className="text-sm font-bold">All paddles are in optimal operating condition!</p>
                  <p className="mt-1 text-xs">No equipment currently flagged for maintenance.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Paddle Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#E1A728]">Pro shop</p>
                <h3 className="mt-1 font-serif text-2xl text-[#1E5336]">
                  {editingPaddle ? 'Edit Paddle Specs' : 'Add New Paddle Inventory'}
                </h3>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-lg font-bold text-[#6B756B] hover:text-[#222222]"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePaddle} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">
                    Paddle Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Selkirk Vanguard"
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">
                    Brand *
                  </label>
                  <input
                    type="text"
                    required
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="e.g. Selkirk, Joola"
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">
                    Model
                  </label>
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="e.g. 16mm Quad"
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">
                    Paddle Type
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as PaddleType)}
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
                  >
                    <option value="Control">Control</option>
                    <option value="Power">Power</option>
                    <option value="All-Around">All-Around</option>
                    <option value="Spin">Spin</option>
                    <option value="Precision">Precision</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">
                    Rental Price (₱)
                  </label>
                  <input
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">
                    Total Stock Quantity
                  </label>
                  <input
                    type="number"
                    value={totalQuantity}
                    onChange={(e) => setTotalQuantity(Number(e.target.value))}
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">
                    Condition
                  </label>
                  <select
                    value={condition}
                    onChange={(e) => setCondition(e.target.value as PaddleCondition)}
                    className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336]"
                  >
                    <option value="New">New</option>
                    <option value="Excellent">Excellent</option>
                    <option value="Good">Good</option>
                    <option value="Fair">Fair</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">
                  Availability Status
                </label>
                <select
                  value={availability}
                  onChange={(e) => setAvailability(e.target.value as PaddleStatus)}
                  className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336] font-bold text-[#1E5336]"
                >
                  <option value="Available">Available</option>
                  <option value="Rented">Rented</option>
                  <option value="Reserved">Reserved</option>
                  <option value="Unavailable">Unavailable</option>
                  <option value="Under Maintenance">Under Maintenance</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#6B756B]">
                  Notes / Maintenance Log
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Notes on grip, surface friction, or repair schedules..."
                  className="w-full border border-[#222222]/20 bg-[#FDFBF7] px-3 py-2 text-xs text-[#222222] outline-none focus:border-[#1E5336] h-20"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-[#222222]/10 pt-4">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className={adminSecondaryButton}
                >
                  Cancel
                </button>
                <button type="submit" className={adminPrimaryButton}>
                  Save Paddle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
