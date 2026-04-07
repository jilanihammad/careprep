import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Next.js middleware: protects all routes except /login and /mfa.
 *
 * The careprep_session cookie contains ONLY the user's role string
 * (e.g., "NURSE", "FACILITY_ADMIN"). No JWT, no user ID, no PHI.
 * The actual JWT validation happens server-side on API calls.
 *
 * Admin routes (/admin/*) require FACILITY_ADMIN or SUPER_ADMIN role.
 * Super-admin routes (/super-admin/*) require SUPER_ADMIN role.
 */
const PUBLIC_PATHS = ["/login", "/mfa"];
const ADMIN_ROLES = new Set(["FACILITY_ADMIN", "SUPER_ADMIN"]);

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
  const sessionCookie = request.cookies.get("careprep_session");
  if (!sessionCookie) {
    const loginUrl = new URL("/login", request.url);
    return NextResponse.redirect(loginUrl);
  }

  // Admin route protection — require FACILITY_ADMIN or SUPER_ADMIN
  if (pathname.startsWith("/admin")) {
    const role = sessionCookie.value;
    if (!ADMIN_ROLES.has(role)) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  // Super-admin route protection — require SUPER_ADMIN
  if (pathname.startsWith("/super-admin")) {
    if (sessionCookie.value !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
