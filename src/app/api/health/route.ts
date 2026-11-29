/** Health check for the host (no sign-in needed). */
export function GET() {
  return Response.json({ ok: true });
}
