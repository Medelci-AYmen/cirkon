import { callBackend, denyUnless, UNREACHABLE } from "@/lib/session";

/** Télécharge les pesées en CSV. Le backend vérifie aussi le rôle. */
export async function GET() {
  const denied = await denyUnless("admin");
  if (denied) return denied;
  try {
    const response = await callBackend("/stats/weighings.csv");
    return new Response(response.body, {
      status: response.status,
      headers: {
        "content-type": response.headers.get("content-type") ?? "text/csv",
        "content-disposition": response.headers.get("content-disposition") ?? "attachment",
        "cache-control": "no-store",
      },
    });
  } catch {
    return Response.json({ detail: UNREACHABLE }, { status: 502 });
  }
}
