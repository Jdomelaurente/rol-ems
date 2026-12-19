import { handleOAuthStart } from '@/lib/auth/oauth-callback'

export async function GET(request: Request) {
  return handleOAuthStart(request, 'facebook')
}
