import { asUser } from "@/lib/db";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Serves an uploaded image. Images never change once uploaded, so they cache forever. */
export async function GET(_request: Request, { params }: RouteContext<"/api/media/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response("No encontrado", { status: 404 });
  const [row] = await asUser(null, (tx) => tx<{ content_type: string; data: Buffer }[]>`
    select content_type, data from public.media where id = ${id}`);
  if (!row) return new Response("No encontrado", { status: 404 });
  return new Response(new Uint8Array(row.data), {
    headers: {
      "Content-Type": row.content_type,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
