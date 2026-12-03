/** (S10) GET /api/push/key: the VAPID public key a phone subscribes with. Public by design; the private key never leaves Vercel env. */
import { json } from '../_lib/http.js';

export function GET(): Response {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  if (!publicKey) return json(503, { error: 'push not configured' });
  return new Response(JSON.stringify({ publicKey }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' },
  });
}
