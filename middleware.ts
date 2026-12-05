import { NextRequest, NextResponse } from 'next/server'
import { verifyJwt } from '@/lib/jwt'

const COOKIE = 'bm360_jwt'
const enc = new TextEncoder()

async function verify(token: string): Promise<{ uid: string; role: string; type: string; exp?: number } | null> {
  try {
    return verifyJwt(token)
  } catch {
    return null
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Public routes
  if (
    pathname === '/' ||
    pathname === '/login' ||
    pathname.startsWith('/api/') ||
    pathname.startsWith('/raise-complaint') ||
    pathname.startsWith('/qr-codes') ||
    pathname.startsWith('/_next') ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next()
  }

  const token = req.cookies.get(COOKIE)?.value
  const session = token ? await verify(token) : null

  // Not authenticated → back to login
  if (!session) {
    const url = req.nextUrl.clone()
    url.pathname = '/'
    return NextResponse.redirect(url)
  }

  // Admin area — Admin role only
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (session.role !== 'Admin') {
      const url = req.nextUrl.clone()
      url.pathname = '/itpo-dashboard'
      return NextResponse.redirect(url)
    }
    return NextResponse.next()
  }

  // ITPO / Agency / Official portals — any authenticated user
  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
