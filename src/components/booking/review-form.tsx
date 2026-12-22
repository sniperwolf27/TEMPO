"use client";

import { useState, useTransition } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { submitReview } from "@/actions/reviews";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const LABELS = ["", "Mala", "Regular", "Buena", "Muy buena", "Excelente"];

/** Star rating + comment for a completed appointment, through its private link. */
export function ReviewForm({
  token,
  existing,
  initialRating,
  businessName,
}: {
  token: string;
  existing: { rating: number; comment: string } | null;
  initialRating: number;
  businessName: string;
}) {
  const [rating, setRating] = useState(initialRating);
  const [comment, setComment] = useState("");
  const [done, setDone] = useState(existing);
  const [pending, start] = useTransition();

  if (done) {
    return (
      <div id="opinar" className="mt-6 rounded-2xl bg-fill/50 p-4">
        <div className="text-callout font-medium">Tu opinión</div>
        <Stars value={done.rating} readOnly />
        {done.comment && <p className="mt-2 text-subhead text-secondary-foreground">“{done.comment}”</p>}
        <p className="mt-2 text-footnote text-muted-foreground">¡Gracias! Ayudas a otras personas a elegir.</p>
      </div>
    );
  }

  const submit = () =>
    start(async () => {
      const result = await submitReview(token, rating, comment);
      if (result.ok) {
        setDone({ rating, comment: comment.trim() });
        toast.success("¡Gracias por tu opinión!");
      } else toast.error(result.error);
    });

  return (
    <div id="opinar" className="mt-6 rounded-2xl bg-primary-tint p-4">
      <div className="text-headline">¿Qué tal tu visita a {businessName}?</div>
      <Stars value={rating} onChange={setRating} />
      {rating > 0 && <div className="text-footnote text-secondary-foreground">{LABELS[rating]}</div>}
      <label htmlFor="review-comment" className="sr-only">Comentario</label>
      <Textarea
        id="review-comment"
        className="mt-3 min-h-20 bg-surface"
        value={comment}
        onChange={(e) => setComment(e.target.value.slice(0, 1000))}
        placeholder="Cuéntanos qué te gustó (opcional)"
      />
      <Button className="mt-3 w-full" size="lg" disabled={rating === 0} loading={pending} onClick={submit}>
        Publicar opinión
      </Button>
      <p className="mt-2 text-footnote text-muted-foreground">Se publica con tu nombre y la inicial de tu apellido.</p>
    </div>
  );
}

function Stars({ value, onChange, readOnly }: { value: number; onChange?: (v: number) => void; readOnly?: boolean }) {
  return (
    <div className="mt-2 flex gap-1" role={readOnly ? "img" : "radiogroup"} aria-label={`${value} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((n) =>
        readOnly ? (
          <Star key={n} className={cn("size-5", n <= value ? "fill-warning-solid text-warning-solid" : "text-border")} />
        ) : (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={n === value}
            aria-label={`${n} de 5`}
            onClick={() => onChange?.(n)}
            className="grid size-11 cursor-pointer place-items-center rounded-xl transition-transform active:scale-90"
          >
            <Star className={cn("size-8", n <= value ? "fill-warning-solid text-warning-solid" : "text-border")} />
          </button>
        ),
      )}
    </div>
  );
}
