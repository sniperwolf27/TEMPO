import { asUser } from "@/lib/db";
import { dbErrorMessage } from "@/lib/errors";
import { MEDIA_LIMITS, MEDIA_TYPES, mediaUrl, type MediaBucket } from "@/lib/media";
import { getSessionUserId } from "@/lib/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Image upload. Who may write where is decided by the media table's RLS
 * policies: avatars into the user's own folder, business media into a
 * business the user manages.
 */
export async function POST(request: Request) {
  const userId = await getSessionUserId();
  if (!userId) return Response.json({ error: "Inicia sesión para subir imágenes." }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const bucket = form?.get("bucket");
  const folder = form?.get("folder");
  if (!(file instanceof File) || (bucket !== "avatars" && bucket !== "business-media") || typeof folder !== "string" || !UUID.test(folder)) {
    return Response.json({ error: "Solicitud no válida." }, { status: 400 });
  }
  if (!(MEDIA_TYPES as readonly string[]).includes(file.type)) {
    return Response.json({ error: "Elige una imagen JPEG, PNG, WebP o AVIF." }, { status: 415 });
  }
  if (file.size === 0 || file.size > MEDIA_LIMITS[bucket as MediaBucket]) {
    return Response.json({ error: `La imagen supera el máximo de ${MEDIA_LIMITS[bucket as MediaBucket] / 1024 / 1024} MB.` }, { status: 413 });
  }

  try {
    const data = Buffer.from(await file.arrayBuffer());
    const [row] = await asUser(userId, (tx) => tx<{ id: string }[]>`
      insert into public.media (bucket, folder, content_type, size, data)
      values (${bucket}, ${folder}, ${file.type}, ${data.byteLength}, ${data})
      returning id`);
    return Response.json({ url: mediaUrl(row.id) });
  } catch (error) {
    return Response.json({ error: dbErrorMessage(error) }, { status: 403 });
  }
}
