import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Next.js middleware: protects all routes except /login and /mfa.
 *
 * Since tokens are stored in-memory (HIPAA compliance), this middleware
 * checks for a lightweight session cookie that the auth provider sets
 * after successful login. The actual JWT validation happens server-side.
 */
const PUBLIC_PATHS = ["/login", "/mfa"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public paths
  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  // Allow static assets and API routes
  if (pathname.startsWith("/_next") || pathname.startsWith("/api") || pathname.includes(".")) {
    return NextResponse.next();
  }

  // Check for auth session cookie (set by client after login)
  const hasSession = request.cookies.get("careprep_session");
  if (!hasSession) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
