import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Next.js middleware: protects all routes except /login and /mfa.
 *
 * Since tokens are stored in-memory (HIPAA compliance), this middleware
 * checks for a lightweight session cookie that the auth provider sets
 * after successful login. The actual JWT validation happens server-side.
 *
 * Admin routes (/admin/*) require FACILITY_ADMIN or SUPER_ADMIN role.
 * Super-admin routes (/super-admin/*) require SUPER_ADMIN role.
 * The role is read from the JWT payload stored in the session cookie.
 */
const PUBLIC_PATHS = ["/login", "/mfa"];
const ADMIN_ROLES = new Set(["FACILITY_ADMIN", "SUPER_ADMIN"]);

/** Decode the JWT payload from the session cookie (base64url, no verification — the API validates). */
function getRoleFromSession(cookie: string): string | null {
  try {
    const payload = JSON.parse(atob(cookie.split(".")[1] ?? "")) as { role?: string };
    return payload.role ?? null;
  } catch {
    return null;
  }
}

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
    const role = getRoleFromSession(sessionCookie.value);
    if (!role || !ADMIN_ROLES.has(role)) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  // Super-admin route protection — require SUPER_ADMIN
  if (pathname.startsWith("/super-admin")) {
    const role = getRoleFromSession(sessionCookie.value);
    if (role !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
