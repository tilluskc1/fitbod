/** (S10) Small helpers shared by the push functions: JSON replies, a bounded body read and a same-origin check. */

export const MAX_BODY_BYTES = 8 * 1024;

export function json(status: number, body: unknown): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

/** A browser on another site may not write here. Requests without an Origin header (curl, the scheduler) pass. */
export function crossOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return true;
  }
}

/** The parsed JSON body, or a ready error reply when it is too big or not JSON. */
export async function readJson(request: Request): Promise<{ body: unknown } | { error: Response }> {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY_BYTES) return { error: json(413, { error: 'too large' }) };
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_BODY_BYTES) return { error: json(413, { error: 'too large' }) };
  try {
    return { body: JSON.parse(new TextDecoder().decode(bytes)) as unknown };
  } catch {
    return { error: json(400, { error: 'bad json' }) };
  }
}

/** Who is calling, for rate limits: Vercel sets x-real-ip; never trusted for anything else. */
export function callerOf(request: Request): string {
  return request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
}
