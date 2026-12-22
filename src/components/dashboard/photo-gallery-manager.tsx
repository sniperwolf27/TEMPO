"use client";

import { useRef, useState, useTransition } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { addBusinessPhoto, removeBusinessPhoto } from "@/actions/business";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MAX = 12;

/** Photos of the place and the work, shown as a gallery on the public page. */
export function PhotoGalleryManager({
  businessId,
  photos,
  canManage,
}: {
  businessId: string;
  photos: { id: string; url: string }[];
  canManage: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, startRemove] = useTransition();

  const upload = async (files: FileList) => {
    const list = [...files].slice(0, MAX - photos.length);
    setUploading(true);
    try {
      for (const file of list) {
        if (!TYPES.includes(file.type) || file.size > 5 * 1024 * 1024) {
          toast.error(`${file.name}: usa JPG, PNG o WebP de hasta 5 MB.`);
          continue;
        }
        const body = new FormData();
        body.set("file", file);
        body.set("bucket", "business-media");
        body.set("folder", businessId);
        const response = await fetch("/api/upload", { method: "POST", body });
        const result = (await response.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!response.ok || !result.url) {
          toast.error(result.error ?? "No se pudo subir la foto.");
          continue;
        }
        const saved = await addBusinessPhoto(businessId, result.url);
        if (!saved.ok) toast.error(saved.error);
      }
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Fotos</CardTitle>
          <CardDescription>
            Tu local y tu trabajo. Son lo primero que mira un cliente nuevo antes de reservar. Hasta {MAX} fotos.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {photos.map((p) => (
            <div key={p.id} className="group relative aspect-square overflow-hidden rounded-xl bg-fill">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt="" className="size-full object-cover" />
              {canManage && (
                <button
                  type="button"
                  aria-label="Quitar foto"
                  disabled={removing}
                  onClick={() =>
                    startRemove(async () => {
                      const result = await removeBusinessPhoto(businessId, p.id);
                      if (!result.ok) toast.error(result.error);
                    })
                  }
                  className="absolute top-1.5 right-1.5 grid size-8 cursor-pointer place-items-center rounded-full bg-black/60 text-white"
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
          ))}
          {canManage && photos.length < MAX && (
            <Button
              type="button"
              variant="secondary"
              className="aspect-square h-auto flex-col rounded-xl"
              disabled={uploading}
              onClick={() => input.current?.click()}
            >
              {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
              <span className="text-footnote">{uploading ? "Subiendo…" : "Añadir fotos"}</span>
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept={TYPES.join(",")}
          multiple
          hidden
          onChange={(e) => e.target.files?.length && upload(e.target.files)}
        />
      </CardContent>
    </Card>
  );
}
