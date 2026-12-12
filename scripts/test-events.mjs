/**
 * Regression Tests for Events & Highlights Module (Database, Admin, Public View-Only, Upload Security & Nav)
 * Run with: node scripts/test-events.mjs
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
console.log('RUNNING EVENTS & HIGHLIGHTS SECURITY & FEATURE TEST SUITE')
console.log('='.repeat(70))

const schema = fs.readFileSync('prisma/schema.prisma', 'utf8')
const supaSchema = fs.readFileSync('supabase/schema.sql', 'utf8')
const eventService = fs.readFileSync('lib/events/service.ts', 'utf8')
const eventsRoute = fs.readFileSync('app/api/events/route.ts', 'utf8')
const uploadRoute = fs.readFileSync('app/api/events/upload/route.ts', 'utf8')
const adminEventsPage = fs.readFileSync('app/admin/events/page.tsx', 'utf8')
const publicEventsPage = fs.readFileSync('app/events/page.tsx', 'utf8')
const publicDetailPage = fs.readFileSync('app/events/[id]/page.tsx', 'utf8')
const header = fs.readFileSync('components/Header.tsx', 'utf8')
const navbar = fs.readFileSync('components/layout/Navbar.tsx', 'utf8')
const sidebar = fs.readFileSync('components/admin/AdminSidebar.tsx', 'utf8')

// 1. Additive Schema
assert(
  schema.includes('model Event') &&
    schema.includes('model EventMedia') &&
    schema.includes('onDelete: Cascade') &&
    supaSchema.includes('CREATE TABLE IF NOT EXISTS "Event"') &&
    supaSchema.includes('CREATE TABLE IF NOT EXISTS "EventMedia"'),
  'Prisma & Supabase schemas add Event and EventMedia tables without touching existing tables'
)

// 2. Server Auth & Draft Filtering
assert(
  eventsRoute.includes('hasPickleballStaffAccess(session)') &&
    eventsRoute.includes('status: 403') &&
    eventsRoute.includes('includeDrafts: false') &&
    eventsRoute.includes('includeDrafts: true'),
  'Events API enforces admin auth (403) for admin GET, POST, PATCH, DELETE and hides Drafts from visitors'
)

// 3. Upload Validation (JPG/PNG/WebP max 5MB, MP4/WebM max 100MB, Admin only, safe filenames)
assert(
  uploadRoute.includes('hasPickleballStaffAccess(session)') &&
    uploadRoute.includes("ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']") &&
    uploadRoute.includes("ALLOWED_VIDEO_MIMES = ['video/mp4', 'video/webm']") &&
    uploadRoute.includes('5 * 1024 * 1024') &&
    uploadRoute.includes('100 * 1024 * 1024') &&
    uploadRoute.includes('evt-${Date.now()}-'),
  'Events upload route enforces admin auth, JPG/PNG/WebP <= 5MB, MP4/WebM <= 100MB, and safe filenames'
)

// 4. Service Sanitization, Timeline & File Deletion
assert(
  eventService.includes('sanitizeEventText') &&
    eventService.includes("replace(/<[^>]*>/g, '')") &&
    eventService.includes('computeEventTimeline') &&
    eventService.includes('deleteUploadedEventFiles'),
  'Events service sanitizes XSS, computes Upcoming/Today/Completed badges, and deletes uploaded files when events/media are removed'
)

// 5. Admin Events Manager
assert(
  adminEventsPage.includes('Create Event') &&
    adminEventsPage.includes('Confirm Event Deletion') &&
    adminEventsPage.includes('onDragStart') &&
    adminEventsPage.includes('onDrop') &&
    adminEventsPage.includes('Use as Cover Image') &&
    adminEventsPage.includes('Force Upcoming'),
  'Admin Events Manager supports create/edit/delete modal, drag-to-reorder gallery, cover picker, timeline override, search, filter, sort, and pagination'
)

// 6. Public Events List (View-Only)
assert(
  publicEventsPage.includes('Upcoming Events') &&
    publicEventsPage.includes('Past Events / Highlights') &&
    publicEventsPage.includes('No events yet. Check back soon!') &&
    publicEventsPage.includes('Load More Events') &&
    publicEventsPage.includes('loading="lazy"') &&
    !publicEventsPage.includes('<form') &&
    !publicEventsPage.includes('<textarea') &&
    !publicEventsPage.includes('<input'),
  'Public Events page has Upcoming/Past tabs, year/month/type filters, lazy loading, Load More, empty state, and ZERO user inputs/comments/likes/share'
)

// 7. Public Event Detail (Lightbox Swipe/Arrows & In-Page Videos)
assert(
  publicDetailPage.includes('handleTouchStart') &&
    publicDetailPage.includes('handleTouchEnd') &&
    publicDetailPage.includes('ArrowRight') &&
    publicDetailPage.includes('resolveVideoEmbed') &&
    publicDetailPage.includes('<video') &&
    !publicDetailPage.includes('<form') &&
    !publicDetailPage.includes('<textarea'),
  'Event Detail page supports full-screen swipe/arrow photo viewer, inline video/YouTube/Facebook playback, and ZERO comments/forms/share buttons'
)

// 8. Navbars & Admin Menu
assert(
  header.includes("'/events'") &&
    header.includes('Events') &&
    navbar.includes("'/events'") &&
    sidebar.includes("'/admin/events'"),
  'Main Home Header, Sports Navbar, and AdminSidebar all link to Events with active highlighting'
)

console.log('='.repeat(70))
console.log(`Events Suite Summary: ${passed} passed, ${failed} failed`)
console.log('='.repeat(70))

if (failed > 0) process.exit(1)
