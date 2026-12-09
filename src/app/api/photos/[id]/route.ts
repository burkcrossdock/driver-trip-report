import { sessionFromRequest } from "@/lib/auth";
import { getPhotoForViewer } from "@/lib/data";
import { isUuid, json } from "@/lib/http";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const session = await sessionFromRequest(request);
  if (!session) return json({ error: "Sign in again." }, 401);
  const { id } = await context.params;
  if (!isUuid(id)) return json({ error: "Photo not found." }, 404);
  const bytes = await getPhotoForViewer(id, {
    role: session.role,
    driverId: session.role === "driver" ? session.driverId : undefined,
  });
  if (!bytes) return json({ error: "Photo not found." }, 404);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": "image/jpeg",
      "cache-control": "private, max-age=86400",
      "x-content-type-options": "nosniff",
    },
  });
}
