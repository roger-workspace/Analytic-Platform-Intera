import { hosted } from "@/server/config";
import { signedTicket } from "@/server/connectors/live/dispatch";
import { runSync, needsAttention } from "@/server/connectors/live/run";

export const maxDuration = 300;
export const runtime = "nodejs";

export async function POST(request: Request) {
  const origin = process.env.LIVE_APP_ORIGIN;
  if (
    !hosted() ||
    process.env.LIVE_SYNC_ENABLED !== "yes" ||
    !origin ||
    new URL(request.url).origin !== origin
  )
    return new Response(null, { status: 404 });
  const ticket = signedTicket(
    request.headers.get("x-intera-ticket"),
    process.env.LIVE_DISPATCH_KEY,
  );
  if (!ticket) return new Response(null, { status: 403 });
  try {
    const result = await runSync(ticket);
    if (!result) return new Response(null, { status: 403 });
    return new Response(null, { status: needsAttention(result) ? 502 : 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
