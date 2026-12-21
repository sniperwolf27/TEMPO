import "server-only";
import type { Tx } from "@/lib/db";

/** Uploaded images live in public.media and are served at /api/media/<id>. */
export type MediaBucket = "avatars" | "business-media";

export const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export const MEDIA_LIMITS: Record<MediaBucket, number> = { avatars: 2 * 1024 * 1024, "business-media": 5 * 1024 * 1024 };

const URL_PATTERN = /^\/api\/media\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export const mediaUrl = (id: string) => `/api/media/${id}`;

export function mediaIdFromUrl(url: string | null | undefined) {
  return url ? (URL_PATTERN.exec(url)?.[1] ?? null) : null;
}

/** True when `url` is empty or points at an image uploaded to this bucket and folder. */
export async function isOwnMedia(tx: Tx, url: string | null | undefined, bucket: MediaBucket, folder: string) {
  if (!url) return true;
  const id = mediaIdFromUrl(url);
  if (!id) return false;
  const [row] = await tx`select 1 from public.media where id = ${id} and bucket = ${bucket} and folder = ${folder}`;
  return Boolean(row);
}
