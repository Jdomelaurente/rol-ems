import { NextResponse } from 'next/server'
import path from 'node:path'
import fs from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import sharp from 'sharp'
import { requireApiAuth } from '@/lib/auth/rbac'
import { isValidOrigin } from '@/lib/auth/auth-service'
import { extractRequestMeta, logSecurityEvent } from '@/lib/auth/audit'
import { sanitizePublicUser, updateUserProfileFields } from '@/lib/auth/db'

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'])
const MAX_AVATAR_BYTES = 4 * 1024 * 1024 // 4 MB

export async function POST(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(undefined, { allowLegacyAdmin: false })
  if (!auth.ok) return auth.response
  if (!auth.user) {
    return NextResponse.json({ error: 'Account record unavailable.' }, { status: 404 })
  }

  const formData = await request.formData().catch(() => null)
  if (!formData) {
    return NextResponse.json({ error: 'Invalid multipart upload.' }, { status: 400 })
  }

  const file = formData.get('file')
  const kind = formData.get('kind') === 'banner' ? 'banner' : 'avatar'

  if (!file || typeof file === 'string' || !(file instanceof Blob)) {
    return NextResponse.json({ error: 'Please select an image file to upload.' }, { status: 400 })
  }

  if (file.size <= 0) {
    return NextResponse.json({ error: 'Uploaded file is empty.' }, { status: 400 })
  }

  if (file.size > MAX_AVATAR_BYTES) {
    return NextResponse.json(
      { error: 'Image is too large. Maximum allowed size is 4 MB.' },
      { status: 400 }
    )
  }

  const mimeType = (file.type || '').toLowerCase()
  if (mimeType && !ALLOWED_MIMES.has(mimeType)) {
    return NextResponse.json(
      { error: 'Unsupported file format. Only JPG, PNG, WebP, or GIF images are allowed.' },
      { status: 400 }
    )
  }

  const inputBuffer = Buffer.from(await file.arrayBuffer())

  // Validate real image bytes via sharp and resize safely (strips EXIF)
  let processedBuffer: Buffer
  try {
    const instance = sharp(inputBuffer, { failOn: 'error' })
    const metadata = await instance.metadata()
    if (!metadata.format || !['jpeg', 'png', 'webp', 'gif'].includes(metadata.format)) {
      return NextResponse.json(
        { error: 'File contents are not a valid JPG, PNG, WebP, or GIF image.' },
        { status: 400 }
      )
    }

    processedBuffer =
      kind === 'banner'
        ? await instance
            .rotate()
            .resize(1200, 360, { fit: 'cover', position: 'centre' })
            .webp({ quality: 84 })
            .toBuffer()
        : await instance
            .rotate()
            .resize(256, 256, { fit: 'cover', position: 'centre' })
            .webp({ quality: 86 })
            .toBuffer()
  } catch {
    return NextResponse.json(
      { error: 'Could not decode image file. Please choose a valid image.' },
      { status: 400 }
    )
  }

  const uploadDir = path.resolve(process.cwd(), 'public', 'uploads', 'avatars')
  await fs.mkdir(uploadDir, { recursive: true })

  const safeId = auth.user.id.replace(/[^a-zA-Z0-9_-]/g, '')
  const filename = `${kind}_${safeId}_${randomBytes(6).toString('hex')}.webp`
  const filePath = path.join(uploadDir, filename)
  await fs.writeFile(filePath, processedBuffer)

  const publicUrl = `/uploads/avatars/${filename}`
  const updateRes = await updateUserProfileFields(
    auth.user.id,
    kind === 'banner' ? { coverBannerUrl: publicUrl } : { avatarUrl: publicUrl }
  )

  if (!updateRes.ok || !updateRes.user) {
    return NextResponse.json({ error: 'Could not save uploaded image reference.' }, { status: 500 })
  }

  const meta = extractRequestMeta(request)
  await logSecurityEvent({
    actorUserId: auth.user.id,
    targetUserId: auth.user.id,
    action: kind === 'banner' ? 'profile_banner_uploaded' : 'profile_avatar_uploaded',
    details: { url: publicUrl, bytes: processedBuffer.length },
    ipAddress: meta.ipAddress,
  })

  return NextResponse.json({
    ok: true,
    kind,
    url: publicUrl,
    user: sanitizePublicUser(updateRes.user),
  })
}

export async function DELETE(request: Request) {
  if (!isValidOrigin(request)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  const auth = await requireApiAuth(undefined, { allowLegacyAdmin: false })
  if (!auth.ok) return auth.response
  if (!auth.user) {
    return NextResponse.json({ error: 'Account record unavailable.' }, { status: 404 })
  }

  const { searchParams } = new URL(request.url)
  const kind = searchParams.get('kind') === 'banner' ? 'banner' : 'avatar'

  const updateRes = await updateUserProfileFields(
    auth.user.id,
    kind === 'banner' ? { coverBannerUrl: null } : { avatarUrl: null }
  )

  if (!updateRes.ok || !updateRes.user) {
    return NextResponse.json({ error: 'Could not remove image.' }, { status: 500 })
  }

  return NextResponse.json({
    ok: true,
    user: sanitizePublicUser(updateRes.user),
  })
}
