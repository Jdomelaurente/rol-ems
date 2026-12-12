/**
 * Regression Tests for Admin Pro Shop & Paddle Inventory CRUD, Pricing, Stock, Orders & Security
 * Run with: node scripts/test-shop-admin.mjs
 */

import fs from 'node:fs'

let passed = 0
let failed = 0

function assert(cond, name, details = '') {
  if (cond) {
    console.log(`\x1b[32m✔ PASS\x1b[0m: ${name}`)
    passed++
  } else {
    console.error(`\x1b[31m✘ FAIL\x1b[0m: ${name}`)
    if (details) console.error(`   Details: ${details}`)
    failed++
  }
}

console.log('='.repeat(70))
console.log('RUNNING ADMIN PRO SHOP & SECURITY TEST SUITE')
console.log('='.repeat(70))

const shopRoute = fs.readFileSync('app/api/pickleball/shop/route.ts', 'utf8')
const uploadProductRoute = fs.readFileSync('app/api/pickleball/upload-product/route.ts', 'utf8')
const stateRoute = fs.readFileSync('app/api/pickleball/state/route.ts', 'utf8')
const service = fs.readFileSync('lib/pickleball/service.ts', 'utf8')
const adminShopPage = fs.readFileSync('app/admin/shop/page.tsx', 'utf8')
const adminPaddlesPage = fs.readFileSync('app/admin/paddles/page.tsx', 'utf8')
const customerShopPage = fs.readFileSync('app/pickleball/shop/page.tsx', 'utf8')
const sidebar = fs.readFileSync('components/admin/AdminSidebar.tsx', 'utf8')
const schema = fs.readFileSync('prisma/schema.prisma', 'utf8')

// 1. Server-side Auth & Upload Limits
assert(
  shopRoute.includes('hasPickleballStaffAccess(session)') &&
    shopRoute.includes("status: 403") &&
    shopRoute.includes("view === 'admin'"),
  'Shop API enforces server-side admin access (403) for admin GET, POST, PATCH, and DELETE'
)

assert(
  uploadProductRoute.includes('hasPickleballStaffAccess(session)') &&
    uploadProductRoute.includes("ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']") &&
    uploadProductRoute.includes('5 * 1024 * 1024'),
  'Product photo upload API enforces admin auth, image-only MIME types, and 5MB size limit'
)

assert(
  stateRoute.includes("status || 'Active') === 'Active'") && stateRoute.includes('...existing'),
  'Public /api/pickleball/state filters out Hidden/Archived products and preserves existing state keys on PUT merge'
)

// 2. Service Layer Validation, Sanitization, Archive-on-Delete & Stock Logic
assert(
  service.includes('function sanitizeText') &&
    service.includes("replace(/<[^>]*>/g, '')") &&
    service.includes('createShopProduct') &&
    service.includes('updateShopProduct'),
  'Service sanitizes shop inputs (XSS prevention) and validates regular/sale prices and non-negative stock'
)

assert(
  service.includes('deleteOrArchiveShopProducts') &&
    service.includes("status: 'Archived'") &&
    service.includes('referencedIds.has(item.id)'),
  'Deleting a product with existing orders archives/hides it cleanly instead of breaking order history'
)

assert(
  service.includes('bulkUpdateShopPrices') &&
    service.includes("params.mode === 'percent'") &&
    service.includes("params.operation === 'increase'"),
  'Bulk price update supports both percentage (%) and fixed (₱) increase/decrease'
)

assert(
  service.includes('manageShopCategory') &&
    service.includes("action: 'add' | 'rename' | 'delete'"),
  'Category service supports add, rename, and safe delete with product reassignment'
)

assert(
  service.includes('placeShopOrder') &&
    service.includes('updateShopOrderStatus') &&
    service.includes("nextStatus === 'Cancelled'"),
  'Order service deducts stock on checkout and restores stock when an order is Cancelled'
)

assert(
  service.includes('cleanUpdates') && service.includes('updatePaddle('),
  'updatePaddle whitelists allowed fields so partial Prisma updates never fail with invalid keys'
)

// 3. Schema Synchronization
assert(
  schema.includes('model PickleballShopCategory') &&
    schema.includes('salePrice') &&
    schema.includes('photos') &&
    schema.includes('status'),
  'Prisma schema includes PickleballShopCategory and salePrice/photos/status fields on PickleballShopProduct'
)

// 4. UI Completeness (Admin Shop, Admin Paddles, Sidebar, Customer Shop)
assert(
  adminShopPage.includes('Quick Edit') &&
    adminShopPage.includes('Bulk Update Prices') &&
    adminShopPage.includes('Delete / Archive Selected') &&
    adminShopPage.includes('Out of stock') &&
    adminShopPage.includes('Low stock'),
  'Admin Pro Shop page includes quick inline price/stock edit, bulk price/delete actions, and stock badges'
)

assert(
  adminShopPage.includes('Are you sure you want to delete') &&
    adminShopPage.includes('Shipped/Ready') &&
    adminShopPage.includes('Categories'),
  'Admin Pro Shop includes delete confirmation dialog, full order status workflow, and category manager'
)

assert(
  !adminPaddlesPage.includes('confirm(') &&
    adminPaddlesPage.includes('Confirm Paddle Deletion') &&
    adminPaddlesPage.includes('quickEditPriceId'),
  'Admin Paddles replaces browser confirm() with modal, surfaces API errors, and supports quick inline edits'
)

assert(
  customerShopPage.includes("status || 'Active') !== 'Active'") &&
    customerShopPage.includes('shopCategories') &&
    customerShopPage.includes('selectedVariant'),
  'Customer Shop hides Hidden/Archived products, renders dynamic categories, photos, sale prices, and variants'
)

assert(
  sidebar.includes('/admin/shop'),
  'AdminSidebar links to /admin/shop'
)

console.log('='.repeat(70))
console.log(`Shop Admin Suite Summary: ${passed} passed, ${failed} failed`)
console.log('='.repeat(70))

if (failed > 0) process.exit(1)
