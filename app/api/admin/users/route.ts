import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession, hasSuperAdminAccess, hasPickleballAdminAccess } from '@/lib/auth/session'
import { hashPassword } from '@/lib/auth/password'

export async function GET() {
  const session = await getSession()
  if (!session || !hasPickleballAdminAccess(session)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }

  try {
    const users = await prisma.adminUser.findMany({
      select: {
        id: true,
        username: true,
        role: true,
        name: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { id: 'asc' },
    })

    return NextResponse.json(users)
  } catch (error) {
    console.warn('Failed to load users from DB, returning session fallback:', error)
    return NextResponse.json([
      {
        id: session.userId,
        username: session.username,
        role: session.role || 'super_admin',
        name: 'Super Admin',
        createdAt: new Date().toISOString(),
      },
    ])
  }
}

export async function POST(request: Request) {
  const session = await getSession()
  if (!session || !hasSuperAdminAccess(session)) {
    return NextResponse.json(
      { error: 'Only a Super Admin can create admin or staff accounts.' },
      { status: 403 }
    )
  }

  try {
    const body = await request.json()
    const { username, password, role = 'pickleball_admin', name } = body

    if (!username || typeof username !== 'string' || !username.trim()) {
      return NextResponse.json({ error: 'Username is required' }, { status: 400 })
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 })
    }

    const cleanUsername = username.trim().toLowerCase()

    const existing = await prisma.adminUser.findUnique({
      where: { username: cleanUsername },
    })
    if (existing) {
      return NextResponse.json({ error: 'Username already exists' }, { status: 409 })
    }

    const allowedRoles = ['super_admin', 'pickleball_admin', 'pickleball_staff']
    const assignedRole = allowedRoles.includes(role) ? role : 'pickleball_admin'

    const newUser = await prisma.adminUser.create({
      data: {
        username: cleanUsername,
        passwordHash: hashPassword(password),
        role: assignedRole,
        name: name || null,
      },
      select: {
        id: true,
        username: true,
        role: true,
        name: true,
        createdAt: true,
      },
    })

    return NextResponse.json(newUser, { status: 201 })
  } catch (error: any) {
    console.error('Error creating admin user:', error)
    return NextResponse.json({ error: error.message || 'Failed to create user' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  const session = await getSession()
  if (!session || !hasSuperAdminAccess(session)) {
    return NextResponse.json({ error: 'Only Super Admin can modify roles' }, { status: 403 })
  }

  try {
    const body = await request.json()
    const { id, role, name, password } = body

    if (!id || typeof id !== 'number') {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 })
    }

    const targetUser = await prisma.adminUser.findUnique({ where: { id } })
    if (!targetUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const dataToUpdate: any = {}
    if (role && ['super_admin', 'pickleball_admin', 'pickleball_staff'].includes(role)) {
      dataToUpdate.role = role
    }
    if (name !== undefined) {
      dataToUpdate.name = name
    }
    if (password && typeof password === 'string' && password.length >= 6) {
      dataToUpdate.passwordHash = hashPassword(password)
    }

    const updated = await prisma.adminUser.update({
      where: { id },
      data: dataToUpdate,
      select: {
        id: true,
        username: true,
        role: true,
        name: true,
        updatedAt: true,
      },
    })

    return NextResponse.json(updated)
  } catch (error: any) {
    console.error('Error updating user:', error)
    return NextResponse.json({ error: error.message || 'Failed to update user' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  const session = await getSession()
  if (!session || !hasSuperAdminAccess(session)) {
    return NextResponse.json({ error: 'Only Super Admin can delete users' }, { status: 403 })
  }

  try {
    const { searchParams } = new URL(request.url)
    const idParam = searchParams.get('id')
    const id = idParam ? parseInt(idParam, 10) : null

    if (!id) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 })
    }

    const targetUser = await prisma.adminUser.findUnique({ where: { id } })
    if (!targetUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    // Preserve existing Super Admin: Cannot delete 'admin'
    if (targetUser.username === 'admin') {
      return NextResponse.json({ error: 'The primary Super Admin account cannot be deleted.' }, { status: 400 })
    }

    if (targetUser.id === session.userId) {
      return NextResponse.json({ error: 'Cannot delete your own active account.' }, { status: 400 })
    }

    await prisma.adminUser.delete({ where: { id } })
    return NextResponse.json({ ok: true, message: `User ${targetUser.username} removed.` })
  } catch (error: any) {
    console.error('Error deleting user:', error)
    return NextResponse.json({ error: error.message || 'Failed to delete user' }, { status: 500 })
  }
}

