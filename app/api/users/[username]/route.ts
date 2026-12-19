import { NextResponse } from 'next/server'
import { getAuthenticatedUserFromCookies } from '@/lib/auth/auth-service'
import { getPublicProfileView } from '@/lib/auth/db'

export async function GET(
  _request: Request,
  context: { params: Promise<{ username: string }> }
) {
  const { username } = await context.params
  if (!username) {
    return NextResponse.json({ error: 'Username is required.' }, { status: 400 })
  }

  const viewer = await getAuthenticatedUserFromCookies().catch(() => null)
  const view = await getPublicProfileView(
    decodeURIComponent(username),
    viewer ? { id: viewer.id, role: viewer.role } : null
  )

  if (view.status === 'not_found') {
    return NextResponse.json({ error: 'Profile not found.' }, { status: 404 })
  }

  if (view.status === 'restricted') {
    return NextResponse.json(
      {
        error:
          view.visibility === 'members'
            ? 'This profile is visible to signed-in members only.'
            : 'This profile is set to private.',
        visibility: view.visibility,
      },
      { status: view.visibility === 'members' ? 401 : 403 }
    )
  }

  return NextResponse.json({
    ok: true,
    profile: view.profile,
  })
}
