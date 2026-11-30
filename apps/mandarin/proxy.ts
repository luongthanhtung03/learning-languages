import { NextResponse, type NextRequest } from "next/server";

// The app is for this computer only (it listens on 127.0.0.1). Two cheap guards on top:
// - Host must be localhost: blocks DNS rebinding (a website pointing its own domain at 127.0.0.1)
// - changes (POST/PATCH/DELETE) must come from the app's own pages: blocks other sites in your
//   browser from writing data or uploading files here (CSRF)
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  if (!LOCAL.test(host)) return new NextResponse("Forbidden", { status: 403 });
  if (request.method !== "GET" && request.method !== "HEAD") {
    const origin = request.headers.get("origin");
    if (origin && URL.parse(origin)?.host !== host) return new NextResponse("Forbidden", { status: 403 }); // "null" (sandboxed pages) → 403, not a crash
  }
  return NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
