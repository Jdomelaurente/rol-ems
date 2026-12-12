'use client'

import React, { useState, useEffect, useMemo, useCallback } from 'react'
import Link from 'next/link'
import {
  ShoppingBag,
  Plus,
  Edit,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Search,
  Tag,
  ClipboardList,
  Package,
  Upload,
  X,
  Eye,
  ArrowLeft,
  Loader2,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  Archive,
  Check,
} from 'lucide-react'
import { ShopCategoryItem, ShopItem, ShopOrder, ShopOrderStatus, ShopProductStatus } from '@/lib/data'
import { usePickleball } from '@/context/PickleballContext'

const PAGE_SIZE = 10

function formatPhp(amount: number): string {
  return `₱${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`
}

export default function AdminShopPage() {
  const { refreshState } = usePickleball()

  const [activeTab, setActiveTab] = useState<'products' | 'orders' | 'categories'>('products')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  // Server-loaded Admin Shop state
  const [shopItems, setShopItems] = useState<ShopItem[]>([])
  const [shopCategories, setShopCategories] = useState<ShopCategoryItem[]>([])
  const [shopOrders, setShopOrders] = useState<ShopOrder[]>([])
  const [metrics, setMetrics] = useState({
    totalProducts: 0,
    activeProducts: 0,
    outOfStockCount: 0,
    lowStockCount: 0,
    pendingOrdersCount: 0,
    totalRevenue: 0,
  })

  // Product list filter / sort / pagination
  const [searchQuery, setSearchQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('not_archived')
  const [sortBy, setSortBy] = useState<string>('newest')
  const [currentPage, setCurrentPage] = useState(1)

  // Selection & Quick Inline Editing
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [quickEditPriceId, setQuickEditPriceId] = useState<string | null>(null)
  const [quickPriceVal, setQuickPriceVal] = useState('')
  const [quickSalePriceVal, setQuickSalePriceVal] = useState('')
  const [quickEditStockId, setQuickEditStockId] = useState<string | null>(null)
  const [quickStockVal, setQuickStockVal] = useState('')

  // Add / Edit Product Modal
  const [isProductModalOpen, setIsProductModalOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<ShopItem | null>(null)
  const [prodName, setProdName] = useState('')
  const [prodBrand, setProdBrand] = useState('')
  const [prodCategory, setProdCategory] = useState('accessory')
  const [prodPrice, setProdPrice] = useState('')
  const [prodSalePrice, setProdSalePrice] = useState('')
  const [prodStock, setProdStock] = useState('0')
  const [prodLowStock, setProdLowStock] = useState('5')
  const [prodStatus, setProdStatus] = useState<'Active' | 'Hidden'>('Active')
  const [prodVariants, setProdVariants] = useState('')
  const [prodDescription, setProdDescription] = useState('')
  const [prodBadge, setProdBadge] = useState('')
  const [prodPhotos, setProdPhotos] = useState<string[]>([])
  const [photoUrlInput, setPhotoUrlInput] = useState('')
  const [uploadingPhotos, setUploadingPhotos] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)

  // Delete Confirmation Modal
  const [deleteTargetIds, setDeleteTargetIds] = useState<string[]>([])
  const [deleteTargetLabel, setDeleteTargetLabel] = useState('')

  // Bulk Price Update Modal
  const [isBulkPriceOpen, setIsBulkPriceOpen] = useState(false)
  const [bulkOp, setBulkOp] = useState<'increase' | 'decrease'>('increase')
  const [bulkMode, setBulkMode] = useState<'percent' | 'fixed'>('percent')
  const [bulkValue, setBulkValue] = useState('')

  // Orders Filter & Details Modal
  const [orderSearch, setOrderSearch] = useState('')
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all')
  const [orderDateFilter, setOrderDateFilter] = useState('')
  const [viewingOrder, setViewingOrder] = useState<ShopOrder | null>(null)

  // Categories Tab State
  const [newCategoryName, setNewCategoryName] = useState('')
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null)
  const [editingCategoryName, setEditingCategoryName] = useState('')
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<ShopCategoryItem | null>(null)

  const loadShopAdmin = useCallback(async () => {
    try {
      const res = await fetch('/api/pickleball/shop?view=admin', { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'Failed to load Pro Shop data.' })
        return
      }
      setShopItems(Array.isArray(data.shopItems) ? data.shopItems : [])
      setShopCategories(Array.isArray(data.shopCategories) ? data.shopCategories : [])
      setShopOrders(Array.isArray(data.shopOrders) ? data.shopOrders : [])
      if (data.metrics) setMetrics(data.metrics)
    } catch {
      setFeedback({ type: 'error', message: 'Network error loading Pro Shop management.' })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadShopAdmin()
  }, [loadShopAdmin])

  // Clear selection / reset page when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, categoryFilter, statusFilter, sortBy])

  const getCategoryLabel = useCallback(
    (slug: string) => {
      const found = shopCategories.find((c) => c.slug === slug)
      return found ? found.name : slug
    },
    [shopCategories]
  )

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const filtered = shopItems.filter((item) => {
      const itemStatus = item.status || 'Active'
      const threshold = item.lowStockThreshold ?? 5

      if (statusFilter === 'not_archived' && itemStatus === 'Archived') return false
      if (statusFilter === 'Active' && itemStatus !== 'Active') return false
      if (statusFilter === 'Hidden' && itemStatus !== 'Hidden') return false
      if (statusFilter === 'Archived' && itemStatus !== 'Archived') return false
      if (statusFilter === 'out_of_stock' && (itemStatus === 'Archived' || item.stock > 0)) return false
      if (statusFilter === 'low_stock' && (itemStatus === 'Archived' || item.stock <= 0 || item.stock > threshold)) return false

      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false

      if (q) {
        const matches =
          item.name.toLowerCase().includes(q) ||
          item.brand.toLowerCase().includes(q) ||
          (item.description || '').toLowerCase().includes(q)
        if (!matches) return false
      }
      return true
    })

    const effectivePrice = (p: ShopItem) =>
      p.salePrice && p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : p.price

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'price_asc':
          return effectivePrice(a) - effectivePrice(b)
        case 'price_desc':
          return effectivePrice(b) - effectivePrice(a)
        case 'stock_asc':
          return a.stock - b.stock
        case 'stock_desc':
          return b.stock - a.stock
        case 'name_asc':
          return a.name.localeCompare(b.name)
        case 'newest':
        default: {
          const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0
          const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0
          return tB - tA
        }
      }
    })
  }, [shopItems, searchQuery, categoryFilter, statusFilter, sortBy])

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE))
  const paginatedProducts = filteredProducts.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  )

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase()
    return shopOrders.filter((ord) => {
      if (orderStatusFilter !== 'all' && ord.status !== orderStatusFilter) return false
      if (orderDateFilter) {
        const orderDay = (ord.createdAt || '').slice(0, 10)
        if (orderDay !== orderDateFilter) return false
      }
      if (q) {
        const itemText = (ord.items || []).map((i) => i.productName).join(' ').toLowerCase()
        const hit =
          ord.orderNumber.toLowerCase().includes(q) ||
          ord.customerName.toLowerCase().includes(q) ||
          (ord.customerPhone || '').toLowerCase().includes(q) ||
          (ord.customerEmail || '').toLowerCase().includes(q) ||
          itemText.includes(q)
        if (!hit) return false
      }
      return true
    })
  }, [shopOrders, orderSearch, orderStatusFilter, orderDateFilter])

  // ─── PRODUCT MODAL HANDLERS ──────────────────────────────────────────────────

  const openAddProduct = () => {
    setEditingProduct(null)
    setProdName('')
    setProdBrand('ROL-EMS Pro')
    setProdCategory(shopCategories[0]?.slug || 'accessory')
    setProdPrice('')
    setProdSalePrice('')
    setProdStock('10')
    setProdLowStock('5')
    setProdStatus('Active')
    setProdVariants('')
    setProdDescription('')
    setProdBadge('')
    setProdPhotos([])
    setPhotoUrlInput('')
    setModalError(null)
    setIsProductModalOpen(true)
  }

  const openEditProduct = (item: ShopItem) => {
    setEditingProduct(item)
    setProdName(item.name)
    setProdBrand(item.brand || '')
    setProdCategory(item.category || 'accessory')
    setProdPrice(String(item.price))
    setProdSalePrice(item.salePrice !== undefined && item.salePrice !== null ? String(item.salePrice) : '')
    setProdStock(String(item.stock))
    setProdLowStock(String(item.lowStockThreshold ?? 5))
    setProdStatus(item.status === 'Hidden' ? 'Hidden' : 'Active')
    setProdVariants((item.variants || []).join(', '))
    setProdDescription(item.description || '')
    setProdBadge(item.badge || '')
    const initialPhotos =
      Array.isArray(item.photos) && item.photos.length > 0
        ? item.photos
        : item.imageUrl
        ? [item.imageUrl]
        : []
    setProdPhotos(initialPhotos)
    setPhotoUrlInput('')
    setModalError(null)
    setIsProductModalOpen(true)
  }

  const handleUploadPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploadingPhotos(true)
    setModalError(null)

    try {
      const formData = new FormData()
      Array.from(files).forEach((f) => formData.append('file', f))

      const res = await fetch('/api/pickleball/upload-product', {
        method: 'POST',
        body: formData,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setModalError(data.error || 'Failed to upload product photos.')
        return
      }
      const urls: string[] = Array.isArray(data.urls) ? data.urls : data.url ? [data.url] : []
      setProdPhotos((prev) => Array.from(new Set([...prev, ...urls])))
    } catch {
      setModalError('Network error uploading images.')
    } finally {
      setUploadingPhotos(false)
    }
  }

  const handleAddPhotoUrl = () => {
    const trimmed = photoUrlInput.trim()
    if (!trimmed) return
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/uploads/')) {
      setModalError('Photo URL must start with https://, http://, or /uploads/.')
      return
    }
    setProdPhotos((prev) => Array.from(new Set([...prev, trimmed])))
    setPhotoUrlInput('')
    setModalError(null)
  }

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault()
    setModalError(null)

    const cleanName = prodName.trim()
    const numPrice = Number(prodPrice)
    const numSale = prodSalePrice.trim() ? Number(prodSalePrice) : undefined
    const numStock = Number(prodStock)
    const numLow = Number(prodLowStock || 5)

    if (!cleanName) {
      setModalError('Product name is required.')
      return
    }
    if (!Number.isFinite(numPrice) || numPrice <= 0) {
      setModalError('Regular price must be a number greater than 0.')
      return
    }
    if (numSale !== undefined && (!Number.isFinite(numSale) || numSale <= 0 || numSale >= numPrice)) {
      setModalError('Sale price must be greater than 0 and lower than the regular price.')
      return
    }
    if (!Number.isFinite(numStock) || numStock < 0) {
      setModalError('Stock quantity cannot be negative.')
      return
    }
    if (!Number.isFinite(numLow) || numLow < 0) {
      setModalError('Low-stock threshold cannot be negative.')
      return
    }

    setSaving(true)
    try {
      const payload = {
        name: cleanName,
        brand: prodBrand.trim() || 'ROL-EMS Pro',
        category: prodCategory,
        price: numPrice,
        salePrice: numSale ?? null,
        stock: Math.floor(numStock),
        lowStockThreshold: Math.floor(numLow),
        status: prodStatus,
        variants: prodVariants,
        description: prodDescription.trim(),
        badge: prodBadge.trim(),
        photos: prodPhotos,
        imageUrl: prodPhotos[0] || '',
      }

      const res = await fetch('/api/pickleball/shop', {
        method: editingProduct ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingProduct ? { id: editingProduct.id, updates: payload } : payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setModalError(data.error || 'Could not save product.')
        return
      }

      setIsProductModalOpen(false)
      setFeedback({
        type: 'success',
        message: editingProduct
          ? `Product "${cleanName}" updated successfully.`
          : `New product "${cleanName}" added to the shop.`,
      })
      await Promise.all([loadShopAdmin(), refreshState()])
    } catch {
      setModalError('Network error saving product.')
    } finally {
      setSaving(false)
    }
  }

  // ─── QUICK INLINE PRICE & STOCK ──────────────────────────────────────────────

  const saveQuickPrice = async (item: ShopItem) => {
    const nextPrice = Number(quickPriceVal)
    const nextSale = quickSalePriceVal.trim() ? Number(quickSalePriceVal) : null

    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      setFeedback({ type: 'error', message: 'Regular price must be above 0.' })
      return
    }
    if (nextSale !== null && (!Number.isFinite(nextSale) || nextSale <= 0 || nextSale >= nextPrice)) {
      setFeedback({ type: 'error', message: 'Sale price must be above 0 and less than regular price.' })
      return
    }

    setSaving(true)
    try {
      const res = await fetch('/api/pickleball/shop', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          updates: { price: nextPrice, salePrice: nextSale },
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || 'Failed to update price.' })
        return
      }
      setQuickEditPriceId(null)
      setFeedback({ type: 'success', message: `Updated price for "${item.name}".` })
      await Promise.all([loadShopAdmin(), refreshState()])
    } finally {
      setSaving(false)
    }
  }

  const saveQuickStock = async (item: ShopItem) => {
    const nextStock = Number(quickStockVal)
    if (!Number.isFinite(nextStock) || nextStock < 0) {
      setFeedback({ type: 'error', message: 'Stock cannot be negative.' })
      return
    }

    setSaving(true)
    try {
      const res = await fetch('/api/pickleball/shop', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          updates: { stock: Math.floor(nextStock) },
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || 'Failed to update stock.' })
        return
      }
      setQuickEditStockId(null)
      setFeedback({ type: 'success', message: `Stock updated to ${Math.floor(nextStock)} for "${item.name}".` })
      await Promise.all([loadShopAdmin(), refreshState()])
    } finally {
      setSaving(false)
    }
  }

  const handleToggleStatus = async (item: ShopItem, nextStatus: ShopProductStatus) => {
    setSaving(true)
    try {
      const res = await fetch('/api/pickleball/shop', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, updates: { status: nextStatus } }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || 'Failed to change product visibility.' })
        return
      }
      setFeedback({ type: 'success', message: `"${item.name}" is now ${nextStatus}.` })
      await Promise.all([loadShopAdmin(), refreshState()])
    } finally {
      setSaving(false)
    }
  }

  // ─── DELETE / ARCHIVE & BULK PRICE ───────────────────────────────────────────

  const handleConfirmDelete = async () => {
    if (deleteTargetIds.length === 0) return
    setSaving(true)
    try {
      const res = await fetch('/api/pickleball/shop', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: deleteTargetIds }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || 'Failed to delete product(s).' })
      } else {
        setFeedback({ type: 'success', message: data.message })
        setSelectedIds((prev) => prev.filter((id) => !deleteTargetIds.includes(id)))
        await Promise.all([loadShopAdmin(), refreshState()])
      }
      setDeleteTargetIds([])
    } finally {
      setSaving(false)
    }
  }

  const handleBulkPriceSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const numVal = Number(bulkValue)
    if (!Number.isFinite(numVal) || numVal <= 0) {
      setFeedback({ type: 'error', message: 'Enter a valid adjustment value above 0.' })
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/pickleball/shop', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'bulk_price_update',
          ids: selectedIds,
          operation: bulkOp,
          mode: bulkMode,
          value: numVal,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || 'Bulk price update failed.' })
        return
      }
      setIsBulkPriceOpen(false)
      setBulkValue('')
      setFeedback({ type: 'success', message: data.message })
      await Promise.all([loadShopAdmin(), refreshState()])
    } finally {
      setSaving(false)
    }
  }

  // ─── ORDERS & CATEGORIES HANDLERS ────────────────────────────────────────────

  const handleOrderStatusChange = async (order: ShopOrder, nextStatus: ShopOrderStatus) => {
    setSaving(true)
    try {
      const res = await fetch('/api/pickleball/shop', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'update_order_status',
          orderId: order.id,
          status: nextStatus,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || 'Failed to update order status.' })
        return
      }
      const stockNote =
        nextStatus === 'Cancelled' && order.status !== 'Cancelled'
          ? ' Stock quantities have been restored to inventory.'
          : ''
      setFeedback({
        type: 'success',
        message: `Order ${order.orderNumber} updated to "${nextStatus}".${stockNote}`,
      })
      if (viewingOrder && viewingOrder.id === order.id && data.order) {
        setViewingOrder(data.order)
      }
      await Promise.all([loadShopAdmin(), refreshState()])
    } finally {
      setSaving(false)
    }
  }

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCategoryName.trim()) return
    setSaving(true)
    try {
      const res = await fetch('/api/pickleball/shop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'manage_category',
          categoryAction: 'add',
          name: newCategoryName.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || 'Could not add category.' })
        return
      }
      setNewCategoryName('')
      setFeedback({ type: 'success', message: 'Category added successfully.' })
      await Promise.all([loadShopAdmin(), refreshState()])
    } finally {
      setSaving(false)
    }
  }

  const handleRenameCategory = async (id: string) => {
    if (!editingCategoryName.trim()) return
    setSaving(true)
    try {
      const res = await fetch('/api/pickleball/shop', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'manage_category',
          categoryAction: 'rename',
          id,
          name: editingCategoryName.trim(),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || 'Could not rename category.' })
        return
      }
      setEditingCategoryId(null)
      setFeedback({ type: 'success', message: 'Category renamed.' })
      await Promise.all([loadShopAdmin(), refreshState()])
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteCategory = async () => {
    if (!deleteCategoryTarget) return
    setSaving(true)
    try {
      const res = await fetch(
        `/api/pickleball/shop?categoryId=${encodeURIComponent(deleteCategoryTarget.id)}`,
        { method: 'DELETE' }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.error || 'Failed to delete category.' })
      } else {
        setFeedback({
          type: 'success',
          message: `Deleted "${deleteCategoryTarget.name}". Products in this category were moved to Accessories.`,
        })
        await Promise.all([loadShopAdmin(), refreshState()])
      }
      setDeleteCategoryTarget(null)
    } finally {
      setSaving(false)
    }
  }

  const toggleSelectAllOnPage = () => {
    const pageIds = paginatedProducts.map((p) => p.id)
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id))
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)))
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])))
    }
  }

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]))
  }

  const orderStatusBadgeClass = (status: ShopOrderStatus) => {
    switch (status) {
      case 'Pending':
        return 'bg-amber-100 text-amber-800 border-amber-300'
      case 'Paid':
        return 'bg-sky-100 text-sky-800 border-sky-300'
      case 'Shipped/Ready':
        return 'bg-indigo-100 text-indigo-800 border-indigo-300'
      case 'Completed':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300'
      case 'Cancelled':
        return 'bg-rose-100 text-rose-800 border-rose-300'
      default:
        return 'bg-stone-100 text-stone-800 border-stone-300'
    }
  }

  return (
    <div className="min-h-screen bg-[#F3F0EC] text-[#222222] pb-20">
      {/* Header */}
      <div className="border-b border-[#222222]/15 bg-[#FDFBF7] px-6 py-6">
        <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#1E5336]">
              <ShoppingBag size={14} /> Pro Shop Administration
            </div>
            <h1 className="mt-1 font-serif text-3xl text-[#1E5336]">
              Pro Shop Inventory, Pricing &amp; Orders
            </h1>
            <p className="mt-1 text-xs text-[#6B756B]">
              Manage merchandise, quick-edit PHP prices &amp; stock, track orders, and organize categories.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/admin/dashboard"
              className="flex items-center gap-1.5 border border-[#222222]/20 bg-white px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#222222] hover:bg-stone-50"
            >
              <ArrowLeft size={14} /> Dashboard
            </Link>
            <button
              onClick={openAddProduct}
              className="flex items-center gap-2 bg-[#1E5336] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#FDFBF7] hover:bg-[#153b26] transition"
            >
              <Plus size={14} /> Add Product
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="mx-auto mt-6 max-w-7xl grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="border border-[#222222]/10 bg-white p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B756B]">Total Products</div>
            <div className="mt-1 font-serif text-2xl text-[#1E5336]">{metrics.totalProducts}</div>
            <div className="text-[11px] text-[#6B756B]">{metrics.activeProducts} Active</div>
          </div>
          <div className="border border-[#222222]/10 bg-white p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B756B]">Low Stock Alert</div>
            <div className="mt-1 font-serif text-2xl text-amber-700">{metrics.lowStockCount}</div>
            <div className="text-[11px] text-[#6B756B]">At or below threshold</div>
          </div>
          <div className="border border-[#222222]/10 bg-white p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B756B]">Out of Stock</div>
            <div className="mt-1 font-serif text-2xl text-rose-700">{metrics.outOfStockCount}</div>
            <div className="text-[11px] text-[#6B756B]">0 units remaining</div>
          </div>
          <div className="border border-[#222222]/10 bg-white p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B756B]">Pending / Paid Orders</div>
            <div className="mt-1 font-serif text-2xl text-[#1E5336]">{metrics.pendingOrdersCount}</div>
            <div className="text-[11px] text-[#6B756B]">Awaiting fulfillment</div>
          </div>
          <div className="border border-[#222222]/10 bg-white p-3.5 col-span-2 md:col-span-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#6B756B]">Shop Revenue</div>
            <div className="mt-1 font-serif text-2xl text-[#1E5336]">{formatPhp(metrics.totalRevenue)}</div>
            <div className="text-[11px] text-[#6B756B]">Excluding cancelled</div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto mt-6 max-w-7xl flex flex-wrap gap-2 border-t border-[#222222]/10 pt-4">
          <button
            onClick={() => setActiveTab('products')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider border transition ${
              activeTab === 'products'
                ? 'bg-[#1E5336] text-[#FDFBF7] border-[#1E5336]'
                : 'bg-white text-[#6B756B] border-[#222222]/15 hover:border-[#1E5336]'
            }`}
          >
            <Package size={14} /> Products ({shopItems.filter((i) => i.status !== 'Archived').length})
          </button>
          <button
            onClick={() => setActiveTab('orders')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider border transition ${
              activeTab === 'orders'
                ? 'bg-[#1E5336] text-[#FDFBF7] border-[#1E5336]'
                : 'bg-white text-[#6B756B] border-[#222222]/15 hover:border-[#1E5336]'
            }`}
          >
            <ClipboardList size={14} /> Orders ({shopOrders.length})
          </button>
          <button
            onClick={() => setActiveTab('categories')}
            className={`flex items-center gap-2 px-4 py-2 text-xs font-bold uppercase tracking-wider border transition ${
              activeTab === 'categories'
                ? 'bg-[#1E5336] text-[#FDFBF7] border-[#1E5336]'
                : 'bg-white text-[#6B756B] border-[#222222]/15 hover:border-[#1E5336]'
            }`}
          >
            <Tag size={14} /> Categories ({shopCategories.length})
          </button>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="mx-auto max-w-7xl px-6 py-6">
        {feedback && (
          <div
            className={`mb-5 flex items-center justify-between p-4 text-xs font-bold border shadow-xs ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-rose-50 border-rose-300 text-rose-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              <span>{feedback.message}</span>
            </div>
            <button onClick={() => setFeedback(null)} className="opacity-60 hover:opacity-100">
              <X size={15} />
            </button>
          </div>
        )}

        {loading ? (
          <div className="border border-[#222222]/15 bg-[#FDFBF7] p-12 text-center text-xs text-[#6B756B]">
            <Loader2 className="mx-auto mb-2 animate-spin text-[#1E5336]" size={24} />
            Loading Pro Shop inventory &amp; orders...
          </div>
        ) : (
          <>
            {/* ═════════════════════════════════════════════════════════════════ */}
            {/* TAB 1: PRODUCTS LIST                                             */}
            {/* ═════════════════════════════════════════════════════════════════ */}
            {activeTab === 'products' && (
              <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs space-y-4">
                {/* Search, Filter, Sort Controls */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="relative md:col-span-1">
                    <Search size={14} className="absolute left-3 top-3 text-[#6B756B]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search product name or brand..."
                      className="w-full border border-[#222222]/20 bg-white pl-9 pr-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                    />
                  </div>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="border border-[#222222]/20 bg-white px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                  >
                    <option value="all">All Categories</option>
                    {shopCategories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="border border-[#222222]/20 bg-white px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                  >
                    <option value="not_archived">Active &amp; Hidden</option>
                    <option value="Active">Active Only</option>
                    <option value="Hidden">Hidden Only</option>
                    <option value="low_stock">Low Stock Warning</option>
                    <option value="out_of_stock">Out of Stock (0)</option>
                    <option value="Archived">Archived Products</option>
                  </select>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="border border-[#222222]/20 bg-white px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                  >
                    <option value="newest">Sort: Newest First</option>
                    <option value="price_asc">Sort: Price Low → High</option>
                    <option value="price_desc">Sort: Price High → Low</option>
                    <option value="stock_asc">Sort: Stock Low → High</option>
                    <option value="stock_desc">Sort: Stock High → Low</option>
                    <option value="name_asc">Sort: Name A → Z</option>
                  </select>
                </div>

                {/* Bulk Selection Action Bar */}
                {selectedIds.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border border-[#1E5336]/30 bg-[#1E5336]/5 px-4 py-2.5 text-xs">
                    <span className="font-bold text-[#1E5336]">
                      {selectedIds.length} product{selectedIds.length > 1 ? 's' : ''} selected
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => setIsBulkPriceOpen(true)}
                        className="flex items-center gap-1.5 border border-[#1E5336] bg-white px-3 py-1.5 font-bold text-[#1E5336] hover:bg-[#1E5336] hover:text-white transition"
                      >
                        <TrendingUp size={13} /> Bulk Update Prices
                      </button>
                      <button
                        onClick={() => {
                          setDeleteTargetIds(selectedIds)
                          setDeleteTargetLabel(`${selectedIds.length} selected products`)
                        }}
                        className="flex items-center gap-1.5 border border-rose-500 bg-white px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-600 hover:text-white transition"
                      >
                        <Trash2 size={13} /> Delete / Archive Selected
                      </button>
                      <button
                        onClick={() => setSelectedIds([])}
                        className="px-2 py-1.5 text-[#6B756B] hover:text-[#222222]"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}

                {/* Product Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#222222]/15 bg-[#F3F0EC] text-[10px] uppercase tracking-wider text-[#6B756B]">
                        <th className="p-3 w-8">
                          <input
                            type="checkbox"
                            checked={
                              paginatedProducts.length > 0 &&
                              paginatedProducts.every((p) => selectedIds.includes(p.id))
                            }
                            onChange={toggleSelectAllOnPage}
                          />
                        </th>
                        <th className="p-3">Product</th>
                        <th className="p-3">Category</th>
                        <th className="p-3">Price (Quick Edit)</th>
                        <th className="p-3">Stock (Quick Edit)</th>
                        <th className="p-3 text-center">Status</th>
                        <th className="p-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222222]/10">
                      {paginatedProducts.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-[#6B756B]">
                            No products match your current filters.
                          </td>
                        </tr>
                      ) : (
                        paginatedProducts.map((item) => {
                          const itemStatus = item.status || 'Active'
                          const threshold = item.lowStockThreshold ?? 5
                          const isOutOfStock = item.stock <= 0
                          const isLowStock = item.stock > 0 && item.stock <= threshold
                          const hasSale =
                            item.salePrice !== undefined &&
                            item.salePrice > 0 &&
                            item.salePrice < item.price
                          const thumbUrl =
                            item.imageUrl || (Array.isArray(item.photos) ? item.photos[0] : undefined)

                          return (
                            <tr key={item.id} className="hover:bg-white transition">
                              <td className="p-3">
                                <input
                                  type="checkbox"
                                  checked={selectedIds.includes(item.id)}
                                  onChange={() => toggleSelectRow(item.id)}
                                />
                              </td>
                              <td className="p-3">
                                <div className="flex items-center gap-3">
                                  {thumbUrl ? (
                                    <img
                                      src={thumbUrl}
                                      alt={item.name}
                                      className="h-11 w-11 rounded object-cover border border-[#222222]/15 shrink-0"
                                    />
                                  ) : (
                                    <div className="flex h-11 w-11 items-center justify-center rounded border border-[#222222]/15 bg-[#F3F0EC] text-[#6B756B] shrink-0">
                                      <Package size={16} />
                                    </div>
                                  )}
                                  <div>
                                    <div className="font-bold text-[#1E5336] text-sm">{item.name}</div>
                                    <div className="text-[11px] text-[#6B756B]">
                                      {item.brand}
                                      {item.variants && item.variants.length > 0 && (
                                        <span className="ml-2 text-[10px] text-[#222222]/70">
                                          [{item.variants.join(' · ')}]
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="p-3">
                                <span className="inline-block border border-[#1E5336]/20 bg-[#F3F0EC] px-2 py-0.5 text-[10px] font-bold uppercase text-[#1E5336]">
                                  {getCategoryLabel(item.category)}
                                </span>
                              </td>

                              {/* Inline Quick Price Cell */}
                              <td className="p-3">
                                {quickEditPriceId === item.id ? (
                                  <div className="flex flex-col gap-1 max-w-[170px]">
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="1"
                                        value={quickPriceVal}
                                        onChange={(e) => setQuickPriceVal(e.target.value)}
                                        placeholder="Regular ₱"
                                        className="w-20 border border-[#1E5336] bg-white px-1.5 py-1 text-xs outline-none"
                                      />
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={quickSalePriceVal}
                                        onChange={(e) => setQuickSalePriceVal(e.target.value)}
                                        placeholder="Sale ₱"
                                        className="w-20 border border-[#222222]/30 bg-white px-1.5 py-1 text-xs outline-none"
                                      />
                                    </div>
                                    <div className="flex gap-1">
                                      <button
                                        onClick={() => saveQuickPrice(item)}
                                        disabled={saving}
                                        className="flex items-center gap-1 bg-[#1E5336] px-2 py-0.5 text-[10px] font-bold text-white"
                                      >
                                        <Check size={11} /> Save
                                      </button>
                                      <button
                                        onClick={() => setQuickEditPriceId(null)}
                                        className="border border-[#222222]/20 px-2 py-0.5 text-[10px] text-[#6B756B]"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-2">
                                    <div>
                                      {hasSale ? (
                                        <div>
                                          <span className="font-mono font-bold text-rose-700">
                                            {formatPhp(item.salePrice!)}
                                          </span>
                                          <span className="ml-1.5 font-mono text-[11px] line-through text-[#6B756B]">
                                            {formatPhp(item.price)}
                                          </span>
                                        </div>
                                      ) : (
                                        <span className="font-mono font-bold text-[#1E5336]">
                                          {formatPhp(item.price)}
                                        </span>
                                      )}
                                    </div>
                                    <button
                                      onClick={() => {
                                        setQuickEditPriceId(item.id)
                                        setQuickPriceVal(String(item.price))
                                        setQuickSalePriceVal(
                                          item.salePrice !== undefined && item.salePrice !== null
                                            ? String(item.salePrice)
                                            : ''
                                        )
                                      }}
                                      title="Quick edit price"
                                      className="p-1 text-[#6B756B] hover:text-[#1E5336]"
                                    >
                                      <Edit size={12} />
                                    </button>
                                  </div>
                                )}
                              </td>

                              {/* Inline Quick Stock Cell */}
                              <td className="p-3">
                                {quickEditStockId === item.id ? (
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      min="0"
                                      value={quickStockVal}
                                      onChange={(e) => setQuickStockVal(e.target.value)}
                                      className="w-16 border border-[#1E5336] bg-white px-1.5 py-1 text-xs outline-none"
                                    />
                                    <button
                                      onClick={() => saveQuickStock(item)}
                                      disabled={saving}
                                      className="bg-[#1E5336] p-1 text-white"
                                      title="Save stock"
                                    >
                                      <Check size={12} />
                                    </button>
                                    <button
                                      onClick={() => setQuickEditStockId(null)}
                                      className="border border-[#222222]/20 p-1 text-[#6B756B]"
                                      title="Cancel"
                                    >
                                      <X size={12} />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono font-bold text-sm">{item.stock}</span>
                                    {isOutOfStock ? (
                                      <span className="border border-rose-300 bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-rose-800">
                                        Out of stock
                                      </span>
                                    ) : isLowStock ? (
                                      <span className="border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-800">
                                        Low stock
                                      </span>
                                    ) : null}
                                    <button
                                      onClick={() => {
                                        setQuickEditStockId(item.id)
                                        setQuickStockVal(String(item.stock))
                                      }}
                                      title="Quick edit stock"
                                      className="p-1 text-[#6B756B] hover:text-[#1E5336]"
                                    >
                                      <Edit size={12} />
                                    </button>
                                  </div>
                                )}
                              </td>

                              {/* Status Cell */}
                              <td className="p-3 text-center">
                                {itemStatus === 'Archived' ? (
                                  <div className="flex items-center justify-center gap-1.5">
                                    <span className="inline-flex items-center gap-1 border border-stone-300 bg-stone-200 px-2 py-0.5 text-[10px] font-bold uppercase text-stone-700">
                                      <Archive size={10} /> Archived
                                    </span>
                                    <button
                                      onClick={() => handleToggleStatus(item, 'Active')}
                                      className="text-[10px] font-bold underline text-[#1E5336]"
                                    >
                                      Restore
                                    </button>
                                  </div>
                                ) : (
                                  <select
                                    value={itemStatus}
                                    onChange={(e) =>
                                      handleToggleStatus(item, e.target.value as ShopProductStatus)
                                    }
                                    className={`border px-2 py-1 text-[10px] font-bold uppercase outline-none cursor-pointer ${
                                      itemStatus === 'Active'
                                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                        : 'bg-stone-100 border-stone-300 text-stone-700'
                                    }`}
                                  >
                                    <option value="Active">Active</option>
                                    <option value="Hidden">Hidden</option>
                                  </select>
                                )}
                              </td>

                              {/* Actions */}
                              <td className="p-3 text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    onClick={() => openEditProduct(item)}
                                    className="border border-[#222222]/20 p-1.5 text-[#1E5336] hover:bg-[#1E5336] hover:text-white transition"
                                    title="Edit product details"
                                  >
                                    <Edit size={14} />
                                  </button>
                                  <button
                                    onClick={() => {
                                      setDeleteTargetIds([item.id])
                                      setDeleteTargetLabel(item.name)
                                    }}
                                    className="border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-600 hover:text-white transition"
                                    title="Delete or Archive product"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#222222]/10 pt-3 text-xs text-[#6B756B]">
                  <span>
                    Showing {filteredProducts.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1}–
                    {Math.min(currentPage * PAGE_SIZE, filteredProducts.length)} of{' '}
                    {filteredProducts.length} products
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="flex items-center gap-1 border border-[#222222]/20 bg-white px-2.5 py-1 disabled:opacity-40"
                    >
                      <ChevronLeft size={13} /> Prev
                    </button>
                    <span className="font-bold text-[#222222]">
                      Page {currentPage} of {totalPages}
                    </span>
                    <button
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="flex items-center gap-1 border border-[#222222]/20 bg-white px-2.5 py-1 disabled:opacity-40"
                    >
                      Next <ChevronRight size={13} />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* ═════════════════════════════════════════════════════════════════ */}
            {/* TAB 2: ORDERS MANAGEMENT                                         */}
            {/* ═════════════════════════════════════════════════════════════════ */}
            {activeTab === 'orders' && (
              <div className="border border-[#222222]/15 bg-[#FDFBF7] p-5 shadow-xs space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-3 text-[#6B756B]" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search order #, customer, phone, or item..."
                      className="w-full border border-[#222222]/20 bg-white pl-9 pr-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                    />
                  </div>
                  <select
                    value={orderStatusFilter}
                    onChange={(e) => setOrderStatusFilter(e.target.value)}
                    className="border border-[#222222]/20 bg-white px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                  >
                    <option value="all">All Order Statuses</option>
                    <option value="Pending">Pending</option>
                    <option value="Paid">Paid</option>
                    <option value="Shipped/Ready">Shipped/Ready</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={orderDateFilter}
                      onChange={(e) => setOrderDateFilter(e.target.value)}
                      className="flex-1 border border-[#222222]/20 bg-white px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                    />
                    {orderDateFilter && (
                      <button
                        onClick={() => setOrderDateFilter('')}
                        className="border border-[#222222]/20 bg-white px-2.5 py-2 text-xs text-[#6B756B]"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#222222]/15 bg-[#F3F0EC] text-[10px] uppercase tracking-wider text-[#6B756B]">
                        <th className="p-3">Order #</th>
                        <th className="p-3">Date</th>
                        <th className="p-3">Customer</th>
                        <th className="p-3">Items</th>
                        <th className="p-3 text-right">Total</th>
                        <th className="p-3 text-center">Status</th>
                        <th className="p-3 text-right">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222222]/10">
                      {filteredOrders.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-[#6B756B]">
                            No orders found.
                          </td>
                        </tr>
                      ) : (
                        filteredOrders.map((ord) => (
                          <tr key={ord.id} className="hover:bg-white transition">
                            <td className="p-3 font-mono font-bold text-[#1E5336]">{ord.orderNumber}</td>
                            <td className="p-3 text-[#6B756B]">
                              {ord.createdAt ? new Date(ord.createdAt).toLocaleString('en-PH') : '—'}
                            </td>
                            <td className="p-3">
                              <div className="font-bold text-[#222222]">{ord.customerName}</div>
                              <div className="text-[11px] text-[#6B756B]">{ord.customerPhone}</div>
                            </td>
                            <td className="p-3">
                              {(ord.items || []).map((l, idx) => (
                                <div key={idx}>
                                  {l.quantity}× {l.productName}
                                  {l.variant ? ` (${l.variant})` : ''}
                                </div>
                              ))}
                            </td>
                            <td className="p-3 text-right font-mono font-bold text-[#1E5336]">
                              {formatPhp(ord.totalAmount)}
                            </td>
                            <td className="p-3 text-center">
                              <select
                                value={ord.status}
                                disabled={saving}
                                onChange={(e) =>
                                  handleOrderStatusChange(ord, e.target.value as ShopOrderStatus)
                                }
                                className={`border px-2 py-1 text-[10px] font-bold uppercase outline-none cursor-pointer ${orderStatusBadgeClass(
                                  ord.status
                                )}`}
                              >
                                <option value="Pending">Pending</option>
                                <option value="Paid">Paid</option>
                                <option value="Shipped/Ready">Shipped/Ready</option>
                                <option value="Completed">Completed</option>
                                <option value="Cancelled">Cancelled</option>
                              </select>
                            </td>
                            <td className="p-3 text-right">
                              <button
                                onClick={() => setViewingOrder(ord)}
                                className="inline-flex items-center gap-1 border border-[#222222]/20 px-2.5 py-1 text-[11px] font-bold text-[#1E5336] hover:bg-[#1E5336] hover:text-white transition"
                              >
                                <Eye size={12} /> View
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* ═════════════════════════════════════════════════════════════════ */}
            {/* TAB 3: CATEGORIES MANAGEMENT                                     */}
            {/* ═════════════════════════════════════════════════════════════════ */}
            {activeTab === 'categories' && (
              <div className="border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-xs space-y-6">
                <form onSubmit={handleAddCategory} className="flex flex-wrap items-end gap-3 border-b border-[#222222]/10 pb-5">
                  <div className="flex-1 min-w-[220px]">
                    <label className="block text-[10px] font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                      New Category Name
                    </label>
                    <input
                      type="text"
                      required
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="e.g. Footwear, Pickleball Bags, Hydration"
                      className="w-full border border-[#222222]/20 bg-white px-3 py-2 text-xs outline-none focus:border-[#1E5336]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center gap-1.5 bg-[#1E5336] px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#FDFBF7] hover:bg-[#153b26]"
                  >
                    <Plus size={14} /> Add Category
                  </button>
                </form>

                <div className="divide-y divide-[#222222]/10">
                  {shopCategories.map((cat) => {
                    const count = shopItems.filter(
                      (i) => i.category === cat.slug && i.status !== 'Archived'
                    ).length
                    const isEditing = editingCategoryId === cat.id

                    return (
                      <div key={cat.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div>
                          {isEditing ? (
                            <div className="flex items-center gap-2">
                              <input
                                type="text"
                                value={editingCategoryName}
                                onChange={(e) => setEditingCategoryName(e.target.value)}
                                className="border border-[#1E5336] bg-white px-2.5 py-1 text-xs outline-none"
                              />
                              <button
                                onClick={() => handleRenameCategory(cat.id)}
                                className="bg-[#1E5336] px-3 py-1 text-[11px] font-bold text-white"
                              >
                                Save
                              </button>
                              <button
                                onClick={() => setEditingCategoryId(null)}
                                className="border border-[#222222]/20 px-2.5 py-1 text-[11px]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div>
                              <span className="font-serif text-lg text-[#1E5336]">{cat.name}</span>
                              <span className="ml-2 text-[11px] font-mono text-[#6B756B]">
                                ({cat.slug})
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="border border-[#222222]/15 bg-white px-2.5 py-1 text-[11px] font-bold text-[#6B756B]">
                            {count} product{count === 1 ? '' : 's'}
                          </span>
                          <button
                            onClick={() => {
                              setEditingCategoryId(cat.id)
                              setEditingCategoryName(cat.name)
                            }}
                            className="border border-[#222222]/20 p-1.5 text-[#1E5336] hover:bg-[#1E5336] hover:text-white transition"
                            title="Rename category"
                          >
                            <Edit size={13} />
                          </button>
                          {cat.slug !== 'accessory' && (
                            <button
                              onClick={() => setDeleteCategoryTarget(cat)}
                              className="border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-600 hover:text-white transition"
                              title="Delete category"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 1: ADD / EDIT PRODUCT                                           */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {isProductModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl my-8">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <h3 className="font-serif text-2xl text-[#1E5336]">
                {editingProduct ? `Edit Product: ${editingProduct.name}` : 'Add New Product'}
              </h3>
              <button
                onClick={() => setIsProductModalOpen(false)}
                className="text-[#6B756B] hover:text-black"
              >
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 flex items-center gap-2 border border-rose-300 bg-rose-50 p-3 text-xs font-bold text-rose-900">
                <AlertTriangle size={15} /> {modalError}
              </div>
            )}

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Product Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="e.g. Franklin X-40 Outdoor Balls (3-Pack)"
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Brand
                  </label>
                  <input
                    type="text"
                    value={prodBrand}
                    onChange={(e) => setProdBrand(e.target.value)}
                    placeholder="e.g. Franklin, Selkirk, Tourna"
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Category *
                  </label>
                  <select
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value)}
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  >
                    {shopCategories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Regular Price (₱) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Sale Price (₱, optional)
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={prodSalePrice}
                    onChange={(e) => setProdSalePrice(e.target.value)}
                    placeholder="Leave blank if none"
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Stock Quantity *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Low-Stock Warning (&lt;=)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={prodLowStock}
                    onChange={(e) => setProdLowStock(e.target.value)}
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Status *
                  </label>
                  <select
                    value={prodStatus}
                    onChange={(e) => setProdStatus(e.target.value as 'Active' | 'Hidden')}
                    className="w-full border border-[#222222]/20 bg-white p-2.5 font-bold text-[#1E5336] outline-none"
                  >
                    <option value="Active">Active (Visible in Shop)</option>
                    <option value="Hidden">Hidden (Draft / Admin Only)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Variants (Size / Color, comma separated)
                  </label>
                  <input
                    type="text"
                    value={prodVariants}
                    onChange={(e) => setProdVariants(e.target.value)}
                    placeholder="e.g. Black, Neon Lime, Size M, Size L"
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  />
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Badge (optional)
                  </label>
                  <input
                    type="text"
                    value={prodBadge}
                    onChange={(e) => setProdBadge(e.target.value)}
                    placeholder="e.g. Best Seller, New, Sale"
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                  Description
                </label>
                <textarea
                  value={prodDescription}
                  onChange={(e) => setProdDescription(e.target.value)}
                  rows={3}
                  placeholder="Describe specs, grip feel, materials, or pack size..."
                  className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                />
              </div>

              {/* Multiple Photos Upload */}
              <div className="border border-[#222222]/15 bg-[#F3F0EC] p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold uppercase tracking-wider text-[#6B756B]">
                    Product Photos (JPG, PNG, WebP · Max 5MB each)
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 bg-[#1E5336] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#153b26]">
                    {uploadingPhotos ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />}
                    {uploadingPhotos ? 'Uploading...' : 'Upload Photos'}
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      multiple
                      disabled={uploadingPhotos}
                      onChange={(e) => handleUploadPhotos(e.target.files)}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={photoUrlInput}
                    onChange={(e) => setPhotoUrlInput(e.target.value)}
                    placeholder="Or paste an image URL (https://...)"
                    className="flex-1 border border-[#222222]/20 bg-white px-2.5 py-1.5 text-xs outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddPhotoUrl}
                    className="border border-[#1E5336] bg-white px-3 py-1.5 text-[11px] font-bold text-[#1E5336]"
                  >
                    Add URL
                  </button>
                </div>

                {prodPhotos.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {prodPhotos.map((url, idx) => (
                      <div key={url} className="relative group">
                        <img
                          src={url}
                          alt={`Product ${idx + 1}`}
                          className={`h-16 w-16 rounded object-cover border-2 ${
                            idx === 0 ? 'border-[#1E5336]' : 'border-[#222222]/20'
                          }`}
                        />
                        {idx === 0 && (
                          <span className="absolute bottom-0 left-0 right-0 bg-[#1E5336]/90 text-center text-[8px] font-bold uppercase text-white">
                            Main
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setProdPhotos((prev) => prev.filter((u) => u !== url))}
                          className="absolute -top-1.5 -right-1.5 rounded-full bg-rose-600 p-0.5 text-white shadow"
                          title="Remove photo"
                        >
                          <X size={10} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-[#222222]/10 pt-4">
                <button
                  type="button"
                  onClick={() => setIsProductModalOpen(false)}
                  className="border border-[#222222]/20 px-4 py-2 font-bold uppercase text-[#6B756B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingPhotos}
                  className="bg-[#1E5336] px-5 py-2 font-bold uppercase tracking-wider text-white hover:bg-[#153b26] disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingProduct ? 'Save Changes' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 2: DELETE / ARCHIVE CONFIRMATION                                */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {deleteTargetIds.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl space-y-4">
            <h3 className="font-serif text-xl text-rose-800">Confirm Product Removal</h3>
            <p className="text-xs text-[#222222]">
              Are you sure you want to delete <strong className="text-[#1E5336]">{deleteTargetLabel}</strong>?
            </p>
            <p className="border border-amber-300 bg-amber-50 p-3 text-[11px] text-amber-900">
              To keep customer order history intact, any product that already appears in existing orders will be <strong>Archived / Hidden</strong> instead of permanently removed. Products with no order history will be deleted permanently.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setDeleteTargetIds([])}
                className="border border-[#222222]/20 px-4 py-2 text-xs font-bold uppercase text-[#6B756B]"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={saving}
                className="bg-rose-600 px-4 py-2 text-xs font-bold uppercase text-white hover:bg-rose-700"
              >
                {saving ? 'Processing...' : 'Yes, Delete / Archive'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 3: BULK PRICE UPDATE                                            */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {isBulkPriceOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <h3 className="font-serif text-xl text-[#1E5336]">
                Bulk Update Prices ({selectedIds.length} selected)
              </h3>
              <button onClick={() => setIsBulkPriceOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleBulkPriceSubmit} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Action
                  </label>
                  <select
                    value={bulkOp}
                    onChange={(e) => setBulkOp(e.target.value as 'increase' | 'decrease')}
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none"
                  >
                    <option value="increase">Increase Prices (+)</option>
                    <option value="decrease">Decrease Prices (-)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                    Type
                  </label>
                  <select
                    value={bulkMode}
                    onChange={(e) => setBulkMode(e.target.value as 'percent' | 'fixed')}
                    className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none"
                  >
                    <option value="percent">Percentage (%)</option>
                    <option value="fixed">Fixed Amount (₱)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-[#6B756B] mb-1">
                  Amount ({bulkMode === 'percent' ? '%' : '₱'}) *
                </label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={bulkValue}
                  onChange={(e) => setBulkValue(e.target.value)}
                  placeholder={bulkMode === 'percent' ? 'e.g. 10 for 10%' : 'e.g. 50 for ₱50'}
                  className="w-full border border-[#222222]/20 bg-white p-2.5 outline-none focus:border-[#1E5336]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsBulkPriceOpen(false)}
                  className="border border-[#222222]/20 px-4 py-2 font-bold uppercase text-[#6B756B]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-[#1E5336] px-4 py-2 font-bold uppercase text-white hover:bg-[#153b26]"
                >
                  {saving ? 'Updating...' : 'Apply to Selected'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 4: ORDER DETAILS                                                */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {viewingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-[#222222]/10 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#6B756B]">
                  Order Summary
                </span>
                <h3 className="font-serif text-2xl text-[#1E5336]">{viewingOrder.orderNumber}</h3>
              </div>
              <button onClick={() => setViewingOrder(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 border border-[#222222]/10 bg-white p-3">
              <div>
                <div className="text-[10px] font-bold uppercase text-[#6B756B]">Customer</div>
                <div className="font-bold text-sm text-[#222222]">{viewingOrder.customerName}</div>
                <div className="text-[#6B756B]">{viewingOrder.customerPhone}</div>
                {viewingOrder.customerEmail && (
                  <div className="text-[#6B756B]">{viewingOrder.customerEmail}</div>
                )}
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase text-[#6B756B]">Payment &amp; Status</div>
                <div className="font-bold text-[#1E5336]">{viewingOrder.paymentMethod}</div>
                <div className="mt-1">
                  <span
                    className={`inline-block border px-2 py-0.5 text-[10px] font-bold uppercase ${orderStatusBadgeClass(
                      viewingOrder.status
                    )}`}
                  >
                    {viewingOrder.status}
                  </span>
                </div>
              </div>
            </div>

            <div className="border border-[#222222]/10 bg-white divide-y divide-[#222222]/10">
              {(viewingOrder.items || []).map((line, i) => (
                <div key={i} className="flex items-center justify-between p-3">
                  <div>
                    <div className="font-bold text-[#222222]">
                      {line.quantity}× {line.productName}
                    </div>
                    {line.variant && (
                      <div className="text-[11px] text-[#6B756B]">Variant: {line.variant}</div>
                    )}
                    <div className="text-[11px] text-[#6B756B]">
                      {formatPhp(line.unitPrice)} each
                    </div>
                  </div>
                  <div className="font-mono font-bold text-[#1E5336]">
                    {formatPhp(line.subtotal)}
                  </div>
                </div>
              ))}
              <div className="flex items-center justify-between bg-[#F3F0EC] p-3 font-bold">
                <span>Order Total</span>
                <span className="font-mono text-base text-[#1E5336]">
                  {formatPhp(viewingOrder.totalAmount)}
                </span>
              </div>
            </div>

            {viewingOrder.notes && (
              <div className="border border-[#222222]/10 bg-white p-3">
                <span className="font-bold uppercase text-[#6B756B]">Customer Notes: </span>
                <span>{viewingOrder.notes}</span>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setViewingOrder(null)}
                className="bg-[#1E5336] px-5 py-2 font-bold uppercase text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═════════════════════════════════════════════════════════════════════ */}
      {/* MODAL 5: DELETE CATEGORY CONFIRMATION                                 */}
      {/* ═════════════════════════════════════════════════════════════════════ */}
      {deleteCategoryTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md border border-[#222222]/15 bg-[#FDFBF7] p-6 shadow-2xl space-y-4">
            <h3 className="font-serif text-xl text-rose-800">Delete Category?</h3>
            <p className="text-xs text-[#222222]">
              Are you sure you want to delete the category <strong>{deleteCategoryTarget.name}</strong>? Any products in this category will automatically be moved to <strong>Accessories</strong>.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setDeleteCategoryTarget(null)}
                className="border border-[#222222]/20 px-4 py-2 text-xs font-bold uppercase text-[#6B756B]"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteCategory}
                disabled={saving}
                className="bg-rose-600 px-4 py-2 text-xs font-bold uppercase text-white hover:bg-rose-700"
              >
                Yes, Delete Category
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
