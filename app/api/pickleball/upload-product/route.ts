import { NextResponse } from 'next/server'
import path from 'node:path'
import fs from 'node:fs'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024 // 5 MB
const MAX_FILES_PER_REQUEST = 8

export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session || !hasPickleballStaffAccess(session)) {
      return NextResponse.json(
        { error: 'Unauthorized: Admin access required to upload product images.' },
        { status: 403 }
      )
    }

    const formData = await request.formData().catch(() => null)
    if (!formData) {
      return NextResponse.json({ error: 'Invalid form data' }, { status: 400 })
    }

    const rawEntries = [...formData.getAll('file'), ...formData.getAll('files')]
    const files = rawEntries.filter(
      (entry): entry is File => typeof entry !== 'string' && entry instanceof Blob
    )

    if (files.length === 0) {
      return NextResponse.json(
        { error: 'Please select at least one valid product image (JPG, PNG, or WebP).' },
        { status: 400 }
      )
    }

    if (files.length > MAX_FILES_PER_REQUEST) {
      return NextResponse.json(
        { error: `Maximum ${MAX_FILES_PER_REQUEST} product images can be uploaded at once.` },
        { status: 400 }
      )
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    const uploadDir = path.resolve(process.cwd(), 'public', 'uploads', 'products')

    const uploadedUrls: string[] = []

    for (const file of files) {
      if (file.size === 0) {
        return NextResponse.json({ error: 'Uploaded file is empty.' }, { status: 400 })
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          { error: 'Image size exceeds 5MB limit. Please upload a smaller image.' },
          { status: 400 }
        )
      }

      const mimeType = (file.type || '').toLowerCase()
      if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
        return NextResponse.json(
          { error: 'Invalid file format. Only JPG, JPEG, PNG, and WebP images are allowed.' },
          { status: 400 }
        )
      }

      let ext = 'jpg'
      if (mimeType.includes('png')) ext = 'png'
      else if (mimeType.includes('webp')) ext = 'webp'

      const uniqueName = `prod-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`
      const fileBuffer = Buffer.from(await file.arrayBuffer())
      let savedUrl: string | null = null

      if (supabaseUrl && serviceKey && !supabaseUrl.includes('[YOUR-PROJECT]')) {
        try {
          const uploadUrl = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/product-images/${uniqueName}`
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
            savedUrl = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/product-images/${uniqueName}`
          }
        } catch (storageErr) {
          console.warn('Supabase product storage fallback notice:', storageErr)
        }
      }

      if (!savedUrl) {
        if (!fs.existsSync(uploadDir)) {
          fs.mkdirSync(uploadDir, { recursive: true })
        }
        const filePath = path.join(uploadDir, uniqueName)
        fs.writeFileSync(filePath, fileBuffer)
        savedUrl = `/uploads/products/${uniqueName}`
      }

      uploadedUrls.push(savedUrl)
    }

    return NextResponse.json({
      success: true,
      url: uploadedUrls[0],
      urls: uploadedUrls,
      count: uploadedUrls.length,
    })
  } catch (error: any) {
    console.error('Error handling product image upload:', error)
    return NextResponse.json(
      { error: error?.message || 'Failed to upload product image.' },
      { status: 500 }
    )
  }
}
