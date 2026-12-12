import { NextResponse } from 'next/server'
import path from 'node:path'
import fs from 'node:fs'
import { getSession, hasPickleballStaffAccess } from '@/lib/auth/session'

const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
const ALLOWED_VIDEO_MIMES = ['video/mp4', 'video/webm']
const MAX_IMAGE_BYTES = 5 * 1024 * 1024 // 5 MB
const MAX_VIDEO_BYTES = 100 * 1024 * 1024 // 100 MB
const MAX_FILES_PER_REQUEST = 15

export async function POST(request: Request) {
  try {
    const session = await getSession()
    if (!session || !hasPickleballStaffAccess(session)) {
      return NextResponse.json(
        { error: 'Unauthorized: Admin access required to upload event media.' },
        { status: 403 }
      )
    }

    const formData = await request.formData().catch(() => null)
    if (!formData) {
      return NextResponse.json({ error: 'Invalid form data.' }, { status: 400 })
    }

    const rawEntries = [...formData.getAll('file'), ...formData.getAll('files')]
    const files = rawEntries.filter(
      (entry): entry is File => typeof entry !== 'string' && entry instanceof Blob
    )

    if (files.length === 0) {
      return NextResponse.json(
        { error: 'Please select at least one image (JPG, PNG, WebP) or video (MP4, WebM).' },
        { status: 400 }
      )
    }

    if (files.length > MAX_FILES_PER_REQUEST) {
      return NextResponse.json(
        { error: `Maximum ${MAX_FILES_PER_REQUEST} files can be uploaded at once.` },
        { status: 400 }
      )
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    const uploadDir = path.resolve(process.cwd(), 'public', 'uploads', 'events')

    const uploaded: { url: string; mediaType: 'photo' | 'video_file'; filename: string }[] = []

    for (const file of files) {
      if (file.size === 0) {
        return NextResponse.json({ error: 'Uploaded file is empty.' }, { status: 400 })
      }

      const mimeType = (file.type || '').toLowerCase()
      const isImage = ALLOWED_IMAGE_MIMES.includes(mimeType)
      const isVideo = ALLOWED_VIDEO_MIMES.includes(mimeType)

      if (!isImage && !isVideo) {
        return NextResponse.json(
          {
            error:
              'Invalid file format. Only JPG, PNG, WebP images and MP4, WebM videos are allowed.',
          },
          { status: 400 }
        )
      }

      if (isImage && file.size > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { error: 'Image size exceeds the 5MB limit.' },
          { status: 400 }
        )
      }

      if (isVideo && file.size > MAX_VIDEO_BYTES) {
        return NextResponse.json(
          { error: 'Video size exceeds the 100MB limit.' },
          { status: 400 }
        )
      }

      let ext = 'jpg'
      if (mimeType === 'image/png') ext = 'png'
      else if (mimeType === 'image/webp') ext = 'webp'
      else if (mimeType === 'video/mp4') ext = 'mp4'
      else if (mimeType === 'video/webm') ext = 'webm'

      const safeFilename = `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
      const fileBuffer = Buffer.from(await file.arrayBuffer())
      let savedUrl: string | null = null

      if (supabaseUrl && serviceKey && !supabaseUrl.includes('[YOUR-PROJECT]')) {
        try {
          const uploadUrl = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/event-media/${safeFilename}`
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
            savedUrl = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/event-media/${safeFilename}`
          }
        } catch (err) {
          console.warn('Supabase event media upload fallback notice:', err)
        }
      }

      if (!savedUrl) {
        if (!fs.existsSync(uploadDir)) {
          fs.mkdirSync(uploadDir, { recursive: true })
        }
        const filePath = path.join(uploadDir, safeFilename)
        fs.writeFileSync(filePath, fileBuffer)
        savedUrl = `/uploads/events/${safeFilename}`
      }

      uploaded.push({
        url: savedUrl,
        mediaType: isVideo ? 'video_file' : 'photo',
        filename: safeFilename,
      })
    }

    return NextResponse.json({
      success: true,
      url: uploaded[0].url,
      mediaType: uploaded[0].mediaType,
      files: uploaded,
    })
  } catch (error: any) {
    console.error('Error handling event upload:', error)
    return NextResponse.json(
      { error: error?.message || 'Failed to upload event media.' },
      { status: 500 }
    )
  }
}
