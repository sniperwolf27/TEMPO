"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { Bell, CheckCheck } from "lucide-react";
import { markNotificationsRead } from "@/actions/notifications";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/lib/format";

export type NotificationItem = {
  id: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

export function NotificationsButton({ items }: { items: NotificationItem[] }) {
  const [, startTransition] = useTransition();
  const [optimistic, markLocal] = useOptimistic(items, (state, ids: string[] | "all") =>
    state.map((n) => (ids === "all" || ids.includes(n.id) ? { ...n, read_at: n.read_at ?? new Date().toISOString() } : n)),
  );
  const unread = optimistic.filter((n) => !n.read_at).length;

  const markAll = () =>
    startTransition(async () => {
      markLocal("all");
      await markNotificationsRead();
    });

  const markOne = (id: string) =>
    startTransition(async () => {
      markLocal([id]);
      await markNotificationsRead([id]);
    });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={unread ? `Notificaciones, ${unread} sin leer` : "Notificaciones"} className="relative">
          <Bell />
          {unread > 0 && (
            <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-destructive-solid px-1 text-[10px] leading-4 font-semibold text-white tabular">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(92vw,380px)] p-0">
        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
          <h2 className="text-headline">Notificaciones</h2>
          {unread > 0 && (
            <Button variant="ghost" size="sm" onClick={markAll}>
              <CheckCheck /> Marcar todo como leído
            </Button>
          )}
        </div>
        {optimistic.length === 0 ? (
          <EmptyState compact icon={Bell} title="Estás al día" description="Aquí verás las novedades de tus reservas." />
        ) : (
          <ul className="max-h-[60vh] overflow-y-auto p-1.5">
            {optimistic.map((n) => {
              const content = (
                <div className="flex gap-3">
                  <span
                    aria-hidden
                    className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-primary")}
                  />
                  <div className="min-w-0">
                    <p className={cn("text-callout", !n.read_at && "font-semibold")}>{n.title}</p>
                    {n.body && <p className="mt-0.5 line-clamp-2 text-subhead text-secondary-foreground">{n.body}</p>}
                    <p className="mt-1 text-footnote text-muted-foreground">{timeAgo(n.created_at)}</p>
                  </div>
                </div>
              );
              return (
                <li key={n.id}>
                  {n.link ? (
                    <PopoverClose asChild>
                      <Link
                        href={n.link}
                        onClick={() => !n.read_at && markOne(n.id)}
                        className="block rounded-xl px-3 py-2.5 transition-colors hover:bg-fill focus-visible:bg-fill focus-visible:outline-none"
                      >
                        {content}
                      </Link>
                    </PopoverClose>
                  ) : (
                    <button
                      type="button"
                      onClick={() => !n.read_at && markOne(n.id)}
                      className="block w-full rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-fill"
                    >
                      {content}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
