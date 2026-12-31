import http from "node:http";
import https from "node:https";
import type { IncomingHttpHeaders } from "node:http";
import type { NextRequest } from "next/server";

const HOP_BY_HOP_REQUEST = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "host",
  "content-length",
]);

const HOP_BY_HOP_RESPONSE = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "content-length",
]);

function backendOrigin(): URL {
  const raw = process.env.BACKEND_ORIGIN || "http://127.0.0.1:8084";
  const origin = new URL(raw);
  if (origin.protocol !== "http:" && origin.protocol !== "https:") {
    throw new Error("BACKEND_ORIGIN must be an http(s) URL");
  }
  return origin;
}

function copyRequestHeaders(request: NextRequest, backend: URL): Record<string, string | string[]> {
  const headers: Record<string, string | string[]> = {};
  request.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_REQUEST.has(lower)) return;
    // Avoid negotiating compression with the API service; keep proxying simple.
    if (lower === "accept-encoding") return;
    headers[lower] = value;
  });
  // Preserve the browser-visible Host so the session service's same-origin CSRF
  // check compares Origin against the public portal host, not the internal one.
  headers.host = request.headers.get("host") || backend.host;
  return headers;
}

function responseHeaders(upstream: IncomingHttpHeaders): Headers {
  const headers = new Headers();
  for (const [key, value] of Object.entries(upstream)) {
    if (!value) continue;
    const lower = key.toLowerCase();
    if (HOP_BY_HOP_RESPONSE.has(lower)) continue;
    if (lower === "set-cookie") {
      for (const cookie of Array.isArray(value) ? value : [value]) {
        headers.append("set-cookie", cookie);
      }
      continue;
    }
    headers.set(lower, Array.isArray(value) ? value.join(", ") : value);
  }
  return headers;
}

/**
 * Same-origin reverse proxy used by the Next.js app for the session service's
 * `/api/*` and `/auth/*` routes. It preserves `Host` and `Origin` so cookies,
 * redirects and CSRF checks behave exactly as if the browser called the Go
 * service directly.
 */
export async function proxyToBackend(request: NextRequest): Promise<Response> {
  let backend: URL;
  try {
    backend = backendOrigin();
  } catch {
    return Response.json({ error: "backend_proxy_misconfigured" }, { status: 500 });
  }

  const method = request.method.toUpperCase();
  const hasBody = method !== "GET" && method !== "HEAD";
  let body: Buffer | undefined;
  if (hasBody) {
    try {
      body = Buffer.from(await request.arrayBuffer());
    } catch {
      return Response.json({ error: "invalid_request_body" }, { status: 400 });
    }
  }

  const headers = copyRequestHeaders(request, backend);
  if (body && body.length > 0) {
    headers["content-length"] = String(body.length);
  }

  const path = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  const transport = backend.protocol === "https:" ? https : http;

  try {
    const upstream = await new Promise<{ status: number; headers: IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
      const outbound = transport.request(
        {
          protocol: backend.protocol,
          hostname: backend.hostname,
          port: backend.port || undefined,
          method,
          path,
          headers,
        },
        (incoming) => {
          const chunks: Buffer[] = [];
          incoming.on("data", (chunk: Buffer) => chunks.push(chunk));
          incoming.on("end", () => {
            resolve({
              status: incoming.statusCode ?? 502,
              headers: incoming.headers,
              body: Buffer.concat(chunks),
            });
          });
          incoming.on("error", reject);
        },
      );
      outbound.on("error", reject);
      if (body && body.length > 0) outbound.write(body);
      outbound.end();
    });

    const status = upstream.status;
    const headersOut = responseHeaders(upstream.headers);
    const noBody = status === 204 || status === 304 || method === "HEAD";
    return new Response(noBody || upstream.body.length === 0 ? null : new Uint8Array(upstream.body), {
      status,
      headers: headersOut,
    });
  } catch {
    return Response.json({ error: "backend_unavailable" }, { status: 502 });
  }
}
