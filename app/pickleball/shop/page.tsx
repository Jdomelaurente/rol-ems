'use client'

import React, { useState, useEffect, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { usePickleball } from '@/context/PickleballContext'
import { useAuth } from '@/context/AuthContext'
import { ShopCategory, ShopItem, Paddle, PaymentMethod } from '@/lib/data'
import ConsentCheckbox from '@/components/legal/ConsentCheckbox'
import Navbar from '@/components/layout/Navbar'
import {
  Search,
  Disc,
  ShoppingBag,
  Filter,
  CheckCircle2,
  Clock,
  CalendarCheck,
  ShieldCheck,
  Layers,
  Sparkles,
  ArrowRight
} from 'lucide-react'

function ShopContent() {
  const searchParams = useSearchParams()
  const tabParam = searchParams.get('tab')

  const {
    shopItems,
    shopCategories,
    buyShopItem,
    paddles,
    paddleRentals,
    openPlaySessions,
    rentPaddle,
  } = usePickleball()
  const { guardAuthAction } = useAuth()

  // Main Dual-Mode Tab
  const [activeTab, setActiveTab] = useState<'rentals' | 'merchandise'>(
    tabParam === 'rentals' ? 'rentals' : tabParam === 'merchandise' ? 'merchandise' : 'rentals'
  )

  useEffect(() => {
    if (tabParam === 'rentals') {
      setActiveTab('rentals')
    } else if (tabParam === 'merchandise') {
      setActiveTab('merchandise')
    }
  }, [tabParam])

  // Merchandise State
  const [selectedCategory, setSelectedCategory] = useState<ShopCategory | 'all'>('all')
  const [merchSearch, setMerchSearch] = useState('')
  const [activeItem, setActiveItem] = useState<ShopItem | null>(null)
  const [checkoutQty, setCheckoutQty] = useState(1)
  const [customerName, setCustomerName] = useState('')
  const [customerContact, setCustomerContact] = useState('')
  const [selectedVariant, setSelectedVariant] = useState('')
  const [merchPaymentMethod, setMerchPaymentMethod] = useState<'GCash' | 'Maya' | 'Cash' | 'Pay at Counter'>('GCash')
  const [checkoutMessage, setCheckoutMessage] = useState('')
  const [checkoutSuccess, setCheckoutSuccess] = useState(false)
  const [submittingMerch, setSubmittingMerch] = useState(false)

  // Paddle Rentals State
  const [selectedType, setSelectedType] = useState<string>('All')
  const [paddleSearch, setPaddleSearch] = useState('')
  const [selectedPaddle, setSelectedPaddle] = useState<Paddle | null>(null)
  const [isRentModalOpen, setIsRentModalOpen] = useState(false)
  const [renterName, setRenterName] = useState('')
  const [renterContact, setRenterContact] = useState('')
  const [attachedToType, setAttachedToType] = useState<'Court Booking' | 'Open Play' | 'Tournament' | 'Standalone'>('Open Play')
  const [attachedToId, setAttachedToId] = useState('')
  const [rentalDuration, setRentalDuration] = useState('2 Hours')
  const [rentalPaymentMethod, setRentalPaymentMethod] = useState<PaymentMethod>('GCash')
  const [rentalSuccessMessage, setRentalSuccessMessage] = useState<string | null>(null)
  const [consent, setConsent] = useState(false)

  const paddleTypes = ['All', 'Control', 'Power', 'All-Around', 'Spin', 'Precision']

  // Filters (hide Hidden/Archived products from customer shop)
  const filteredMerch = shopItems.filter((item) => {
    if ((item.status || 'Active') !== 'Active') return false
    const matchesCat = selectedCategory === 'all' || item.category === selectedCategory
    const matchesSearch =
      item.name.toLowerCase().includes(merchSearch.toLowerCase()) ||
      item.brand.toLowerCase().includes(merchSearch.toLowerCase())
    return matchesCat && matchesSearch
  })

  const filteredPaddles = paddles.filter((p) => {
    const matchesType = selectedType === 'All' ? true : p.type === selectedType
    const matchesSearch =
      p.name.toLowerCase().includes(paddleSearch.toLowerCase()) ||
      p.brand.toLowerCase().includes(paddleSearch.toLowerCase()) ||
      p.model.toLowerCase().includes(paddleSearch.toLowerCase())
    return matchesType && matchesSearch
  })

  // Handlers
  const handleMerchCheckout = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeItem || submittingMerch) return

    setSubmittingMerch(true)
    setCheckoutMessage('')
    try {
      const result = await buyShopItem(activeItem.id, checkoutQty, {
        customerName: customerName.trim(),
        customerPhone: customerContact.trim(),
        paymentMethod: merchPaymentMethod,
        variant: selectedVariant || undefined,
      })
      if (result.success) {
        setCheckoutSuccess(true)
        setCheckoutMessage(`Order Confirmed! ${result.message}`)
        setTimeout(() => {
          setActiveItem(null)
          setCheckoutMessage('')
          setCheckoutSuccess(false)
          setCheckoutQty(1)
          setCustomerName('')
          setCustomerContact('')
          setSelectedVariant('')
        }, 2500)
      } else {
        setCheckoutSuccess(false)
        setCheckoutMessage(result.message)
      }
    } finally {
      setSubmittingMerch(false)
    }
  }

  const handleOpenRentModal = (paddle: Paddle) => {
    guardAuthAction({
      actionLabel: `rent ${paddle.name}`,
      pendingActionKey: 'rent_paddle',
      onAuthenticated: () => {
        setSelectedPaddle(paddle)
        setRentalSuccessMessage(null)
        setConsent(false)
        setIsRentModalOpen(true)
      },
    })
  }

  const handleConfirmRental = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedPaddle || !renterName.trim() || !consent) return

    const selectedSession = openPlaySessions.find((s) => s.id === attachedToId)
    const courtOrSessionStr =
      attachedToType === 'Open Play' && selectedSession
        ? `${selectedSession.court} Open Play (${selectedSession.startTime} - ${selectedSession.endTime})`
        : attachedToType === 'Court Booking'
        ? 'Attached to Court Booking'
        : attachedToType === 'Tournament'
        ? 'Attached to Tournament Match'
        : 'Standalone Paddle Rental'

    const rental = rentPaddle({
      paddleId: selectedPaddle.id,
      paddleName: selectedPaddle.name,
      renterName,
      renterContact,
      attachedToType,
      attachedToId: attachedToId || undefined,
      courtOrSession: courtOrSessionStr,
      date: new Date().toISOString().split('T')[0],
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      duration: rentalDuration,
      totalPrice: selectedPaddle.price,
      paymentMethod: rentalPaymentMethod,
      paymentStatus: rentalPaymentMethod === 'Pay at Counter' ? 'pending' : 'paid',
      status: rentalPaymentMethod === 'Pay at Counter' ? 'Reserved' : 'Active',
    })

    setRentalSuccessMessage(
      `Rental confirmed! Reference #${rental.id}. Collect your paddle at the front desk.`
    )
    setRenterName('')
    setRenterContact('')
  }

  const getStatusBadge = (status: Paddle['availability']) => {
    switch (status) {
      case 'Available':
        return 'border-emerald-300 bg-emerald-50 text-emerald-800'
      case 'Rented':
        return 'border-amber-300 bg-amber-50 text-amber-800'
      case 'Reserved':
        return 'border-blue-300 bg-blue-50 text-blue-800'
      case 'Under Maintenance':
        return 'border-rose-300 bg-rose-50 text-rose-800'
      case 'Unavailable':
      default:
        return 'border-stone-300 bg-stone-100 text-stone-700'
    }
  }

  const availablePaddlesCount = paddles.filter((p) => p.availability === 'Available' && p.quantityAvailable > 0).length
  const activeRentalsCount = paddleRentals.filter((r) => r.status === 'Active' || r.status === 'Reserved').length

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pt-[64px] pb-16">
      <Navbar />

      {/* Header Banner */}
      <section className="bg-[#FDFBF7] border-b border-[#222222]/10 px-6 py-10">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-[0.18em] font-bold text-[#E1A728]">
                  Equipment & Gear Hub
                </span>
                <span className="text-[10px] bg-[#1E5336]/10 text-[#1E5336] font-bold px-2 py-0.5 uppercase tracking-wider">
                  Live Court Inventory
                </span>
              </div>
              <h1 className="mt-2 font-serif text-4xl text-[#1E5336] sm:text-5xl">
                Shop & Paddle Rental
              </h1>
              <p className="mt-2 text-sm text-[#6B756B] max-w-2xl">
                Rent tournament-grade paddles (Selkirk, Joola, CRBN, Paddletek) for your sessions or stock up on official balls, overgrips, and court accessories.
              </p>
            </div>

            {/* Quick Metrics */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="border border-[#222222]/15 bg-[#FDFBF7] p-3.5 min-w-[140px]">
                <p className="text-[9px] uppercase tracking-[0.16em] text-[#6B756B] font-bold">Paddle Rentals</p>
                <p className="font-serif text-2xl text-[#1E5336]">{availablePaddlesCount} Available</p>
                <p className="text-[10px] text-[#E1A728] font-bold">₱150 – ₱200 / session</p>
              </div>
              <div className="border border-[#222222]/15 bg-[#FDFBF7] p-3.5 min-w-[140px]">
                <p className="text-[9px] uppercase tracking-[0.16em] text-[#6B756B] font-bold">On-Court Active</p>
                <p className="font-serif text-2xl text-[#1E5336]">{activeRentalsCount} In Play</p>
                <p className="text-[10px] text-[#6B756B]">Real-time tracked</p>
              </div>
            </div>
          </div>

          {/* Unified Primary Tabs */}
          <div className="mt-8 flex border-b border-[#222222]/15">
            <button
              onClick={() => setActiveTab('rentals')}
              className={`flex items-center gap-2 px-6 py-3.5 text-xs uppercase tracking-[0.16em] font-bold transition border-b-2 ${
                activeTab === 'rentals'
                  ? 'border-[#1E5336] text-[#1E5336] bg-[#1E5336]/5'
                  : 'border-transparent text-[#6B756B] hover:text-[#1E5336] hover:bg-[#222222]/5'
              }`}
            >
              <Disc size={16} className={activeTab === 'rentals' ? 'text-[#E1A728]' : ''} />
              <span>Shop Paddle Rentals</span>
              <span className="ml-1.5 rounded-full bg-[#1E5336] px-2 py-0.5 text-[9px] text-[#FDFBF7]">
                {availablePaddlesCount}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('merchandise')}
              className={`flex items-center gap-2 px-6 py-3.5 text-xs uppercase tracking-[0.16em] font-bold transition border-b-2 ${
                activeTab === 'merchandise'
                  ? 'border-[#1E5336] text-[#1E5336] bg-[#1E5336]/5'
                  : 'border-transparent text-[#6B756B] hover:text-[#1E5336] hover:bg-[#222222]/5'
              }`}
            >
              <ShoppingBag size={16} className={activeTab === 'merchandise' ? 'text-[#E1A728]' : ''} />
              <span>Pro Shop Merchandise</span>
              <span className="ml-1.5 rounded-full bg-[#222222]/10 px-2 py-0.5 text-[9px] text-[#222222]">
                {shopItems.length}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <div className="mx-auto max-w-7xl px-6 py-8">

        {/* ═══════════════════════════════════════════════════════════════════════ */}
        {/* TAB 1: SHOP PADDLE RENTALS                                            */}
        {/* ═══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'rentals' && (
          <div className="space-y-8 animate-in fade-in duration-200">
            {/* Filter and Search Bar for Paddles */}
            <div className="border border-[#222222]/10 bg-[#FDFBF7] p-5 shadow-xs">
              <div className="flex flex-col sm:flex-row gap-4 justify-between items-center">
                <div className="relative w-full sm:max-w-md">
                  <Search size={15} className="absolute left-3.5 top-3.5 text-[#6B756B]" />
                  <input
                    type="text"
                    placeholder="Search paddles by model, brand, or control..."
                    value={paddleSearch}
                    onChange={(e) => setPaddleSearch(e.target.value)}
                    className="w-full border border-[#222222]/20 bg-transparent pl-10 pr-4 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <span className="text-[10px] uppercase tracking-[0.14em] font-bold text-[#6B756B] mr-1 flex items-center gap-1">
                    <Filter size={13} />
                    Type:
                  </span>
                  {paddleTypes.map((type) => (
                    <button
                      key={type}
                      onClick={() => setSelectedType(type)}
                      className={`border px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] font-bold transition ${
                        selectedType === type
                          ? 'bg-[#1E5336] border-[#1E5336] text-[#FDFBF7]'
                          : 'bg-[#FDFBF7] border-[#222222]/15 text-[#6B756B] hover:border-[#1E5336] hover:text-[#1E5336]'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Paddle Inventory Table */}
            <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#222222]/10 pb-3 mb-4 gap-2">
                <div>
                  <h2 className="font-serif text-xl text-[#1E5336]">Paddle Rental Inventory Table</h2>
                  <p className="mt-1 text-xs text-[#6B756B]">
                    Real-time court availability for Open Play sessions, bookings, and matches
                  </p>
                </div>
                <span className="text-[10px] uppercase tracking-[0.14em] text-[#1E5336] font-bold bg-[#1E5336]/10 px-3 py-1 rounded">
                  {availablePaddlesCount} Available Now
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#222222]/10 bg-[#F3F0EC] text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">
                    <tr>
                      <th className="p-3">Paddle</th>
                      <th className="p-3">Brand & Model</th>
                      <th className="p-3">Type</th>
                      <th className="p-3 text-right">Rental Rate</th>
                      <th className="p-3 text-center">Availability</th>
                      <th className="p-3 text-center">Condition</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222222]/10">
                    {filteredPaddles.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-[#6B756B]">
                          No paddles found matching your criteria. Try resetting filters.
                        </td>
                      </tr>
                    ) : (
                      filteredPaddles.map((paddle) => {
                        const isAvailable = paddle.availability === 'Available' && paddle.quantityAvailable > 0
                        const buttonLabel =
                          paddle.availability === 'Under Maintenance'
                            ? 'Under Maintenance'
                            : paddle.availability === 'Rented'
                            ? 'Currently Rented'
                            : paddle.availability === 'Reserved'
                            ? 'Reserved'
                            : paddle.availability === 'Unavailable'
                            ? 'Unavailable'
                            : isAvailable
                            ? 'Rent Now'
                            : 'Out of Stock'

                        return (
                          <tr key={paddle.id} className="transition hover:bg-[#F3F0EC]/50">
                            <td className="p-3 font-bold text-[#1E5336]">
                              <div className="flex items-center gap-2">
                                <Disc size={16} className="text-[#E1A728]" />
                                <span>{paddle.name}</span>
                              </div>
                            </td>
                            <td className="p-3 text-[#222222]">{paddle.brand} · {paddle.model}</td>
                            <td className="p-3">
                              <span className="border border-[#222222]/15 bg-[#F3F0EC] px-2 py-0.5 text-[10px] font-bold uppercase text-[#222222]">
                                {paddle.type}
                              </span>
                            </td>
                            <td className="p-3 text-right font-mono font-bold text-[#1E5336]">₱{paddle.price}</td>
                            <td className="p-3 text-center">
                              <span className={`border px-2 py-0.5 text-[10px] font-bold uppercase ${getStatusBadge(paddle.availability)}`}>
                                {paddle.availability} ({paddle.quantityAvailable}/{paddle.totalQuantity})
                              </span>
                            </td>
                            <td className="p-3 text-center text-[#6B756B]">{paddle.condition}</td>
                            <td className="p-3 text-right">
                              <button
                                disabled={!isAvailable}
                                onClick={() => handleOpenRentModal(paddle)}
                                className={`px-3 py-1.5 text-[10px] uppercase tracking-[0.12em] font-bold transition ${
                                  isAvailable
                                    ? 'bg-[#1E5336] text-[#FDFBF7] hover:bg-[#153b26]'
                                    : 'bg-[#222222]/10 text-[#6B756B] cursor-not-allowed'
                                }`}
                              >
                                {buttonLabel}
                              </button>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Detailed Equipment Specifications Cards */}
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-serif text-2xl text-[#1E5336]">Featured Rental Models & Demo Paddles</h2>
                <span className="text-xs text-[#6B756B]">Showing {filteredPaddles.length} models</span>
              </div>

              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {filteredPaddles.map((paddle) => {
                  const isAvailable = paddle.availability === 'Available' && paddle.quantityAvailable > 0
                  return (
                    <div
                      key={paddle.id}
                      className="flex flex-col justify-between border border-[#222222]/15 bg-[#FDFBF7] p-6 transition hover:border-[#1E5336]"
                    >
                      <div>
                        <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3 mb-3">
                          <span className="text-[10px] uppercase font-bold tracking-[0.14em] text-[#E1A728]">
                            {paddle.brand}
                          </span>
                          <span className={`border px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold ${getStatusBadge(paddle.availability)}`}>
                            {paddle.availability}
                          </span>
                        </div>

                        <h3 className="font-serif text-xl text-[#1E5336]">{paddle.name}</h3>
                        <p className="mt-0.5 text-xs text-[#6B756B]">{paddle.model}</p>

                        <div className="mt-4 space-y-2 text-xs">
                          <div className="flex items-center justify-between border-b border-[#222222]/5 pb-1">
                            <span className="text-[#6B756B]">Paddle Type:</span>
                            <span className="font-bold text-[#1E5336]">{paddle.type}</span>
                          </div>
                          <div className="flex items-center justify-between border-b border-[#222222]/5 pb-1">
                            <span className="text-[#6B756B]">Rental Rate:</span>
                            <span className="font-mono font-bold text-[#1E5336]">₱{paddle.price} / session</span>
                          </div>
                          <div className="flex items-center justify-between border-b border-[#222222]/5 pb-1">
                            <span className="text-[#6B756B]">Stock Available:</span>
                            <span className="font-bold text-[#222222]">{paddle.quantityAvailable} of {paddle.totalQuantity}</span>
                          </div>
                          <div className="flex items-center justify-between border-b border-[#222222]/5 pb-1">
                            <span className="text-[#6B756B]">Condition:</span>
                            <span className="font-bold text-[#1E5336]">{paddle.condition}</span>
                          </div>
                          <div className="flex items-center justify-between pb-1">
                            <span className="text-[#6B756B]">Standard Duration:</span>
                            <span className="text-[#222222]">{paddle.rentalDuration}</span>
                          </div>
                        </div>

                        {paddle.notes && (
                          <p className="mt-3 border border-[#222222]/10 bg-[#F3F0EC] p-2.5 text-[11px] italic text-[#555]">
                            "{paddle.notes}"
                          </p>
                        )}
                      </div>

                      <div className="mt-6 pt-4 border-t border-[#222222]/10">
                        <button
                          disabled={!isAvailable}
                          onClick={() => handleOpenRentModal(paddle)}
                          className={`w-full py-2.5 text-[10px] uppercase tracking-[0.16em] font-bold transition ${
                            isAvailable
                              ? 'bg-[#1E5336] text-[#FDFBF7] hover:bg-[#153b26]'
                              : 'bg-[#222222]/10 text-[#6B756B] cursor-not-allowed'
                          }`}
                        >
                          {isAvailable ? 'Rent This Paddle' : 'Unavailable'}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════════ */}
        {/* TAB 2: PRO SHOP MERCHANDISE                                           */}
        {/* ═══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'merchandise' && (
          <div className="space-y-8 animate-in fade-in duration-200">
            {/* Search and Category Bar for Merch */}
            <div className="border border-[#222222]/10 bg-[#FDFBF7] p-5 shadow-xs">
              <div className="relative">
                <Search size={15} className="absolute left-3.5 top-3.5 text-[#6B756B]" />
                <input
                  type="text"
                  placeholder="Search balls, overgrips, edge guard tape, lead tape..."
                  value={merchSearch}
                  onChange={(e) => setMerchSearch(e.target.value)}
                  className="w-full border border-[#222222]/20 bg-transparent pl-10 pr-4 py-3 text-xs outline-none focus:border-[#1E5336]"
                />
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-[#222222]/10 pt-4">
                <button
                  onClick={() => setSelectedCategory('all')}
                  className={`border px-3.5 py-1.5 text-[10px] uppercase tracking-[0.14em] font-bold transition ${
                    selectedCategory === 'all'
                      ? 'border-[#1E5336] bg-[#1E5336] text-[#FDFBF7]'
                      : 'border-[#222222]/20 bg-[#FDFBF7] text-[#6B756B] hover:border-[#222222]/40'
                  }`}
                >
                  All Items
                </button>
                {shopCategories.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.slug)}
                    className={`border px-3.5 py-1.5 text-[10px] uppercase tracking-[0.14em] font-bold transition ${
                      selectedCategory === cat.slug
                        ? 'border-[#1E5336] bg-[#1E5336] text-[#FDFBF7]'
                        : 'border-[#222222]/20 bg-[#FDFBF7] text-[#6B756B] hover:border-[#222222]/40'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Merchandise Product Cards Grid */}
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {filteredMerch.map((item) => {
                const threshold = item.lowStockThreshold ?? 5
                const isLowStock = item.stock <= threshold && item.stock > 0
                const isOutOfStock = item.stock === 0
                const hasSale = item.salePrice !== undefined && item.salePrice > 0 && item.salePrice < item.price
                const unitPrice = hasSale ? item.salePrice! : item.price
                const thumbUrl = item.imageUrl || (Array.isArray(item.photos) ? item.photos[0] : undefined)

                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between border border-[#222222]/10 bg-[#FDFBF7] p-5 transition hover:border-[#1E5336]"
                  >
                    <div>
                      {thumbUrl && (
                        <div className="mb-3 overflow-hidden border border-[#222222]/10 bg-white">
                          <img
                            src={thumbUrl}
                            alt={item.name}
                            className="h-36 w-full object-cover"
                          />
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="border border-[#1E5336]/20 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#1E5336]">
                          Pickleball Pro
                        </span>
                        {item.badge && (
                          <span className="border border-[#E1A728]/40 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#E1A728]">
                            {item.badge}
                          </span>
                        )}
                      </div>

                      <h3 className="mt-3 font-serif text-lg text-[#1E5336]">{item.name}</h3>
                      <p className="text-[11px] text-[#6B756B]">{item.brand}</p>
                      <p className="mt-2 text-xs leading-5 text-[#6B756B]">{item.description}</p>
                    </div>

                    <div className="mt-6 border-t border-[#222222]/10 pt-4">
                      <div className="flex items-center justify-between">
                        <div>
                          {hasSale ? (
                            <div className="flex items-baseline gap-1.5">
                              <span className="font-serif text-2xl text-rose-700">₱{unitPrice}</span>
                              <span className="text-xs line-through text-[#6B756B]">₱{item.price}</span>
                            </div>
                          ) : (
                            <span className="font-serif text-2xl text-[#1E5336]">₱{item.price}</span>
                          )}
                          <span className="block text-[10px] text-[#6B756B]">{item.isRental ? '/ session' : 'per unit'}</span>
                        </div>

                        <div className="text-right">
                          {isOutOfStock ? (
                            <span className="border border-[#222222]/20 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#6B756B]">
                              Out of Stock
                            </span>
                          ) : isLowStock ? (
                            <span className="border border-[#E1A728]/40 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#E1A728]">
                              Low: {item.stock}
                            </span>
                          ) : (
                            <span className="border border-[#1E5336]/20 px-2 py-0.5 text-[9px] uppercase tracking-[0.12em] font-bold text-[#1E5336]">
                              In Stock ({item.stock})
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        disabled={isOutOfStock}
                        onClick={() => {
                          guardAuthAction({
                            actionLabel: `checkout ${item.name}`,
                            pendingActionKey: 'checkout_merch',
                            onAuthenticated: () => {
                              setActiveItem(item)
                              setCheckoutQty(1)
                              setSelectedVariant(item.variants?.[0] || '')
                              setCheckoutMessage('')
                              setCheckoutSuccess(false)
                            },
                          })
                        }}
                        className={`mt-4 w-full py-2.5 text-[10px] uppercase tracking-[0.16em] font-bold transition ${
                          isOutOfStock
                            ? 'bg-[#222222]/10 text-[#6B756B] cursor-not-allowed'
                            : 'bg-[#1E5336] text-[#FDFBF7] hover:bg-[#153d27]'
                        }`}
                      >
                        Buy Product
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

      </div>

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 1: PADDLE RENTAL CHECKOUT MODAL                                 */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {isRentModalOpen && selectedPaddle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="w-full max-w-lg border border-[#222222]/10 bg-[#FDFBF7] p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-[0.18em] text-[#E1A728]">
                  Court Equipment Rental
                </span>
                <h3 className="font-serif text-2xl text-[#1E5336]">Rent {selectedPaddle.name}</h3>
              </div>
              <button
                onClick={() => setIsRentModalOpen(false)}
                className="text-[#6B756B] hover:text-[#222222] font-bold p-1 text-lg"
              >
                ✕
              </button>
            </div>

            {rentalSuccessMessage ? (
              <div className="my-6 space-y-4">
                <div className="border border-emerald-500 bg-emerald-50 p-4 text-emerald-900 rounded">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <CheckCircle2 size={18} className="text-emerald-700" />
                    <span>Reservation Successful!</span>
                  </div>
                  <p className="mt-1 text-xs">{rentalSuccessMessage}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsRentModalOpen(false)}
                  className="w-full bg-[#1E5336] py-3 text-xs uppercase tracking-[0.14em] font-bold text-[#FDFBF7]"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleConfirmRental} className="mt-4 space-y-4 text-xs">
                {/* Paddle Summary Box */}
                <div className="border border-[#222222]/15 bg-[#F3F0EC] p-3.5 flex justify-between items-center">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#6B756B] font-bold">{selectedPaddle.brand} · {selectedPaddle.model}</p>
                    <p className="font-serif text-base text-[#1E5336]">{selectedPaddle.name}</p>
                    <p className="text-[11px] text-[#6B756B]">Type: {selectedPaddle.type} | Condition: {selectedPaddle.condition}</p>
                  </div>
                  <div className="text-right">
                    <span className="font-serif text-2xl text-[#1E5336]">₱{selectedPaddle.price}</span>
                    <span className="block text-[9px] uppercase tracking-wider text-[#6B756B]">per session</span>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">
                      Renter Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Maria Santos"
                      value={renterName}
                      onChange={(e) => setRenterName(e.target.value)}
                      className="mt-1.5 w-full border border-[#222222]/20 bg-white px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">
                      Contact Number *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="0917-XXX-XXXX"
                      value={renterContact}
                      onChange={(e) => setRenterContact(e.target.value)}
                      className="mt-1.5 w-full border border-[#222222]/20 bg-white px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">
                      Attach To Activity
                    </label>
                    <select
                      value={attachedToType}
                      onChange={(e) => setAttachedToType(e.target.value as any)}
                      className="mt-1.5 w-full border border-[#222222]/20 bg-white px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                    >
                      <option value="Open Play">Open Play Session</option>
                      <option value="Court Booking">Court Booking</option>
                      <option value="Tournament">Tournament Match</option>
                      <option value="Standalone">Standalone Rental (No Court)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">
                      Rental Duration
                    </label>
                    <select
                      value={rentalDuration}
                      onChange={(e) => setRentalDuration(e.target.value)}
                      className="mt-1.5 w-full border border-[#222222]/20 bg-white px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                    >
                      <option value="1 Hour">1 Hour (₱{selectedPaddle.price})</option>
                      <option value="2 Hours">2 Hours (Standard)</option>
                      <option value="3 Hours">3 Hours</option>
                      <option value="Half Day (4 hrs)">Half Day (4 Hours)</option>
                    </select>
                  </div>
                </div>

                {attachedToType === 'Open Play' && (
                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">
                      Select Open Play Court Session
                    </label>
                    <select
                      value={attachedToId}
                      onChange={(e) => setAttachedToId(e.target.value)}
                      className="mt-1.5 w-full border border-[#222222]/20 bg-white px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                    >
                      <option value="">-- Choose active Open Play session --</option>
                      {openPlaySessions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.court} · {s.startTime} - {s.endTime} ({s.players.length}/{s.maxPlayers} players)
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">
                    Payment Method
                  </label>
                  <select
                    value={rentalPaymentMethod}
                    onChange={(e) => setRentalPaymentMethod(e.target.value as PaymentMethod)}
                    className="mt-1.5 w-full border border-[#222222]/20 bg-white px-3 py-2.5 text-xs outline-none focus:border-[#1E5336]"
                  >
                    <option value="GCash">GCash E-Wallet</option>
                    <option value="Maya">Maya</option>
                    <option value="Pay at Counter">Pay at Counter (Cash/Card)</option>
                    <option value="Cash">Cash on Hand</option>
                  </select>
                </div>

                <div className="pt-2">
                  <ConsentCheckbox
                    id="paddle-rental-consent"
                    agreed={consent}
                    onChange={setConsent}
                  />
                </div>

                <div className="flex items-center justify-between border-t border-[#222222]/10 pt-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-[#6B756B] font-bold">Total Rental Fee</p>
                    <p className="font-serif text-2xl text-[#1E5336]">₱{selectedPaddle.price}</p>
                  </div>
                  <button
                    type="submit"
                    disabled={!consent || !renterName.trim()}
                    className={`px-6 py-3 text-xs uppercase tracking-[0.14em] font-bold transition ${
                      consent && renterName.trim()
                        ? 'bg-[#1E5336] text-[#FDFBF7] hover:bg-[#153b26]'
                        : 'bg-[#222222]/15 text-[#6B756B] cursor-not-allowed'
                    }`}
                  >
                    Confirm & Reserve
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 2: MERCHANDISE CHECKOUT MODAL                                   */}
      {/* ═══════════════════════════════════════════════════════════════════════ */}
      {activeItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md border border-[#222222]/10 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <h3 className="font-serif text-xl text-[#1E5336]">Pro Shop Checkout</h3>
              <button onClick={() => setActiveItem(null)} className="p-1 text-[#6B756B] hover:text-black">✕</button>
            </div>

            {checkoutMessage && (
              <div
                className={`my-3 border p-3 text-xs font-bold ${
                  checkoutSuccess
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-rose-300 bg-rose-50 text-rose-900'
                }`}
              >
                {checkoutMessage}
              </div>
            )}

            <form onSubmit={handleMerchCheckout} className="mt-4 space-y-4 text-xs">
              <div className="border border-[#222222]/10 bg-[#F3F0EC] p-4">
                <p className="text-[10px] uppercase tracking-[0.14em] text-[#1E5336] font-bold">{activeItem.brand}</p>
                <p className="font-serif text-lg text-[#1E5336]">{activeItem.name}</p>
                <p className="mt-1 font-bold text-[#1E5336]">
                  ₱{activeItem.salePrice && activeItem.salePrice > 0 && activeItem.salePrice < activeItem.price ? activeItem.salePrice : activeItem.price} each
                </p>
              </div>

              {activeItem.variants && activeItem.variants.length > 0 && (
                <div>
                  <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">
                    Variant / Option
                  </label>
                  <select
                    value={selectedVariant}
                    onChange={(e) => setSelectedVariant(e.target.value)}
                    className="mt-2 w-full border border-[#222222]/20 bg-transparent px-3 py-3 text-sm outline-none focus:border-[#1E5336]"
                  >
                    {activeItem.variants.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">Quantity</label>
                <div className="mt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCheckoutQty((q) => Math.max(1, q - 1))}
                    className="flex h-8 w-8 items-center justify-center border border-[#222222]/20 font-bold hover:border-[#1E5336]"
                  >
                    -
                  </button>
                  <span className="font-serif text-lg text-[#1E5336]">{checkoutQty}</span>
                  <button
                    type="button"
                    onClick={() => setCheckoutQty((q) => Math.min(activeItem.stock, q + 1))}
                    className="flex h-8 w-8 items-center justify-center border border-[#222222]/20 font-bold hover:border-[#1E5336]"
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">Customer Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Juan Rivera"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="mt-2 w-full border border-[#222222]/20 bg-transparent px-3 py-3 text-sm outline-none focus:border-[#1E5336]"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">Mobile / Contact Number *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 0917 123 4567"
                  value={customerContact}
                  onChange={(e) => setCustomerContact(e.target.value)}
                  className="mt-2 w-full border border-[#222222]/20 bg-transparent px-3 py-3 text-sm outline-none focus:border-[#1E5336]"
                />
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-[0.14em] text-[#6B756B] font-bold">Payment Option</label>
                <select
                  value={merchPaymentMethod}
                  onChange={(e) => setMerchPaymentMethod(e.target.value as any)}
                  className="mt-2 w-full border border-[#222222]/20 bg-transparent px-3 py-3 text-sm outline-none focus:border-[#1E5336]"
                >
                  <option value="GCash">GCash E-Wallet</option>
                  <option value="Maya">Maya</option>
                  <option value="Pay at Counter">Pay at Counter</option>
                  <option value="Cash">Cash on Hand</option>
                </select>
              </div>

              <div className="flex items-center justify-between border-t border-[#222222]/10 pt-3">
                <span className="font-bold text-[#6B756B]">Total Payable:</span>
                <span className="font-serif text-2xl text-[#1E5336]">
                  ₱{(activeItem.salePrice && activeItem.salePrice > 0 && activeItem.salePrice < activeItem.price ? activeItem.salePrice : activeItem.price) * checkoutQty}
                </span>
              </div>

              <button
                type="submit"
                disabled={submittingMerch}
                className="w-full bg-[#1E5336] py-3 text-[10px] uppercase tracking-[0.16em] font-bold text-[#FDFBF7] hover:bg-[#153d27] disabled:opacity-50"
              >
                {submittingMerch ? 'Placing Order...' : 'Confirm Order & Pay'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default function ShopPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F3F0EC] pt-24 text-center text-sm text-[#6B756B]">Loading Shop & Paddle Rentals...</div>}>
      <ShopContent />
    </Suspense>
  )
}
