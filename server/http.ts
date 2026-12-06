import type { IncomingMessage, ServerResponse } from 'node:http';
import { analyse } from './analyse.js';
export type ApiRequest = IncomingMessage & { body?: unknown };
export function respond(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(body));
}
function error(code: string, message: string) { return { error: { code, message, retryable: false } }; }
const requests = new Map<string, { count: number; until: number }>();
function rateAllowed(req: IncomingMessage): boolean {
  const now = Date.now();
  for (const [key, item] of requests) if (item.until < now) requests.delete(key);
  // Ephemeral best-effort per-instance protection. No request content is retained.
  const ip = (Array.isArray(req.headers['x-forwarded-for']) ? req.headers['x-forwarded-for'][0] : req.headers['x-forwarded-for'])?.split(',')[0].trim() || req.socket.remoteAddress || 'unknown';
  const bucket = requests.get(ip) ?? { count: 0, until: now + 60_000 };
  bucket.count++;
  if (requests.size >= 1000 && !requests.has(ip)) return false;
  requests.set(ip, bucket);
  return bucket.count <= 20;
}
export async function handleAnalyse(req: ApiRequest, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); respond(res, 405, error('METHOD_NOT_ALLOWED', 'Use POST /api/analyse.')); return; }
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] ?? '')) { respond(res, 415, error('UNSUPPORTED_MEDIA_TYPE', 'Send an application/json request.')); return; }
  if (req.headers.origin) {
    try {
      if (new URL(req.headers.origin).host !== req.headers.host) { respond(res, 403, error('ORIGIN_REJECTED', 'Cross-origin analysis is not allowed.')); return; }
    } catch { respond(res, 403, error('ORIGIN_REJECTED', 'Invalid request origin.')); return; }
  }
  if (!rateAllowed(req)) { res.setHeader('Retry-After', '60'); respond(res, 429, error('RATE_LIMITED', 'Too many requests. Please wait a minute before trying again.')); return; }
  try {
    let body = req.body;
    if (body === undefined) {
      const chunks: Buffer[] = []; let length = 0;
      for await (const chunk of req) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        length += buffer.length;
        if (length > 64_000) { respond(res, 413, error('BODY_TOO_LARGE', 'The request body is too large.')); return; }
        chunks.push(buffer);
      }
      body = Buffer.concat(chunks).toString('utf8');
    }
    if (typeof body === 'string') {
      if (Buffer.byteLength(body) > 64_000) { respond(res, 413, error('BODY_TOO_LARGE', 'The request body is too large.')); return; }
      try { body = JSON.parse(body); } catch { respond(res, 400, error('INVALID_JSON', 'The request body must be valid JSON.')); return; }
    }
    const result = await analyse(body);
    respond(res, result.status, result.body);
  } catch {
    respond(res, 500, error('INTERNAL_ERROR', 'Analysis could not complete. Your input remains in the editor.'));
  }
}
export function handleConfig(req: IncomingMessage, res: ServerResponse): void {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); respond(res, 405, error('METHOD_NOT_ALLOWED', 'Use GET /api/config.')); return; }
  respond(res, 200, { liveAvailable: Boolean(process.env.LLM_API_KEY || process.env.OPENAI_API_KEY) });
}
