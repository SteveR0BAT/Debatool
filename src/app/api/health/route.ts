export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ ok: true, app: "Debatool", storage: "browser-local" });
}
