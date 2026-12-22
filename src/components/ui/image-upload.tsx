"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const MAX_BYTES = { avatars: 2 * 1024 * 1024, "business-media": 5 * 1024 * 1024 } as const;
const TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

/**
 * Uploads an image to /api/upload under `folder` (a user id for avatars, a
 * business id for business media; the database authorises it) and reports the
 * URL it is served at.
 */
export function ImageUpload({
  bucket,
  folder,
  value,
  onChange,
  shape = "rounded",
  className,
  label = "Subir imagen",
  aspect = "square",
}: {
  bucket: "avatars" | "business-media";
  folder: string;
  value: string | null | undefined;
  onChange: (url: string | null) => void;
  shape?: "circle" | "rounded";
  className?: string;
  label?: string;
  aspect?: "square" | "wide";
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File) => {
    if (!TYPES.includes(file.type)) return toast.error("Elige una imagen JPEG, PNG, WebP o AVIF.");
    if (file.size > MAX_BYTES[bucket]) return toast.error(`La imagen debe pesar menos de ${MAX_BYTES[bucket] / 1024 / 1024} MB.`);
    setUploading(true);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("bucket", bucket);
      body.set("folder", folder);
      const response = await fetch("/api/upload", { method: "POST", body });
      const result = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!response.ok || !result.url) {
        toast.error(result.error ?? "No se pudo subir la imagen. Inténtalo de nuevo.");
        return;
      }
      onChange(result.url);
    } catch (e) {
      console.error(e);
      toast.error("No se pudo subir la imagen. Inténtalo de nuevo.");
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className={cn("flex items-center gap-4", className)}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        className={cn(
          "relative flex shrink-0 cursor-pointer items-center justify-center overflow-hidden border border-dashed border-border bg-surface-sunken text-muted-foreground transition-colors hover:border-primary hover:text-primary focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none",
          shape === "circle" ? "rounded-full" : "rounded-2xl",
          aspect === "wide" ? "h-24 w-44" : "size-20",
        )}
        aria-label={label}
      >
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="h-full w-full object-cover" />
        ) : (
          <ImagePlus className="size-6" />
        )}
        {uploading && (
          <span className="absolute inset-0 flex items-center justify-center bg-surface/70">
            <Loader2 className="size-5 animate-spin" />
          </span>
        )}
      </button>
      <div className="flex flex-col items-start gap-1">
        <Button type="button" size="sm" variant="secondary" onClick={() => input.current?.click()} disabled={uploading}>
          {value ? "Reemplazar" : label}
        </Button>
        {value && (
          <Button type="button" size="sm" variant="destructive-ghost" onClick={() => onChange(null)}>
            <Trash2 /> Quitar
          </Button>
        )}
        <span className="text-footnote text-muted-foreground">JPEG, PNG o WebP, hasta {MAX_BYTES[bucket] / 1024 / 1024} MB</span>
      </div>
      <input
        ref={input}
        type="file"
        accept={TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
      />
    </div>
  );
}
