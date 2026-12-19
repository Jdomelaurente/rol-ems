import { NextResponse } from 'next/server'
import path from 'node:path'
import fs from 'node:fs'
import { requireApiAuth } from '@/lib/auth/rbac'
import { isValidOrigin } from '@/lib/auth/auth-service'

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }
  const auth = await requireApiAuth()
  if (!auth.ok) return auth.response

  try {
    const formData = await request.formData().catch(() => null)
    if (!formData) {
      return NextResponse.json({ error: 'Invalid form data' }, { status: 400 })
    }

    const file = formData.get('file') as File | null
    if (!file || typeof file === 'string' || !(file instanceof Blob)) {
      return NextResponse.json(
        { error: 'A valid government-issued ID image file is required.' },
        { status: 400 }
      )
    }

    // 1. Validate file size
    if (file.size === 0) {
      return NextResponse.json({ error: 'Uploaded file is empty.' }, { status: 400 })
    }
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'File size exceeds 5MB limit. Please upload a compressed or smaller image.' },
        { status: 400 }
      )
    }

    // 2. Validate MIME type
    const mimeType = (file.type || '').toLowerCase()
    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      return NextResponse.json(
        { error: 'Invalid file format. Only JPG, JPEG, PNG, and WebP images are allowed.' },
        { status: 400 }
      )
    }

    // Derive file extension
    let ext = 'jpg'
    if (mimeType.includes('png')) ext = 'png'
    else if (mimeType.includes('webp')) ext = 'webp'
    else if (mimeType.includes('jpeg') || mimeType.includes('jpg')) ext = 'jpg'

    const uniqueId = `id-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`
    const fileBuffer = Buffer.from(await file.arrayBuffer())

    // 3. Check for Remote Supabase Storage Connection
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (supabaseUrl && serviceKey && !supabaseUrl.includes('[YOUR-PROJECT]')) {
      try {
        const uploadUrl = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/valid-ids/${uniqueId}`
        const res = await fetch(uploadUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${serviceKey}`,
            apikey: serviceKey,
            'Content-Type': mimeType,
            'x-upsert': 'true',
          },
          body: fileBuffer,
        })

        if (res.ok) {
          const publicUrl = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/valid-ids/${uniqueId}`
          return NextResponse.json({
            success: true,
            url: publicUrl,
            filename: uniqueId,
            size: file.size,
            mimeType,
            storage: 'supabase',
          })
        }
      } catch (storageErr) {
        console.warn('Supabase Storage upload fallback notice:', storageErr)
      }
    }

    // 4. Local Resilient Storage Fallback
    const uploadDir = path.resolve(process.cwd(), 'public', 'uploads', 'valid-ids')
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true })
    }

    const filePath = path.join(uploadDir, uniqueId)
    fs.writeFileSync(filePath, fileBuffer)

    const localUrl = `/uploads/valid-ids/${uniqueId}`
    return NextResponse.json({
      success: true,
      url: localUrl,
      filename: uniqueId,
      size: file.size,
      mimeType,
      storage: 'local',
    })
  } catch (error: any) {
    console.error('Error handling valid ID upload:', error)
    return NextResponse.json(
      { error: error?.message || 'Failed to upload valid ID image.' },
      { status: 500 }
    )
  }
}
