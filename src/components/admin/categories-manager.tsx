"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteCategory, saveCategory } from "@/actions/admin";
import { FormAlert } from "@/components/auth/auth-card";
import { CATEGORY_ICON_NAMES, CATEGORY_ICONS } from "@/components/category-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Switch } from "@/components/ui/switch";
import { applyFieldErrors } from "@/lib/forms";
import { cn, pluralize, slugify } from "@/lib/utils";
import { categorySchema, type CategoryInput } from "@/lib/validation/catalog";

export type AdminCategory = { id: string; name: string; slug: string; description: string; icon: string; sort_order: number; is_active: boolean; businesses: number };

export function CategoriesManager({ categories }: { categories: AdminCategory[] }) {
  const [editing, setEditing] = useState<AdminCategory | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminCategory | null>(null);
  return (
    <>
      <PageHeader title="Categorías" description="Cómo se agrupan los negocios para que los encuentren." actions={<Button onClick={() => setEditing("new")}><Plus /> Añadir categoría</Button>} />
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {categories.map((c) => {
          const Icon = CATEGORY_ICONS[c.icon] ?? CATEGORY_ICONS.calendar;
          return (
            <li key={c.id} className={cn("flex items-start gap-3 rounded-2xl border border-border-subtle bg-surface p-4 shadow-card", !c.is_active && "opacity-60")}>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-tint text-primary"><Icon className="size-5" /></span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-callout font-semibold">{c.name}</span>
                  {!c.is_active && <Badge tone="neutral">Oculta</Badge>}
                </div>
                <div className="text-footnote text-muted-foreground">/{c.slug} · {pluralize(c.businesses, "business", "businesses")} · order {c.sort_order}</div>
                {c.description && <p className="mt-1 line-clamp-2 text-subhead text-secondary-foreground">{c.description}</p>}
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={`Acciones para ${c.name}`}><MoreHorizontal /></Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setEditing(c)}><Pencil /> Editar</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem destructive onSelect={() => setDeleting(c)}><Trash2 /> Eliminar</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </li>
          );
        })}
      </ul>
      {editing && (
        <CategoryDialog
          key={editing === "new" ? "new" : editing.id}
          category={editing === "new" ? null : editing}
          nextOrder={Math.max(0, ...categories.map((c) => c.sort_order)) + 1}
          onClose={() => setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`¿Eliminar ${deleting?.name}?`}
        description={deleting?.businesses ? "Hay negocios que usan esta categoría, así que no se puede eliminar. Ocúltala en su lugar." : "Esta acción no se puede deshacer."}
        confirmLabel="Eliminar categoría"
        destructive
        onConfirm={async () => {
          if (!deleting) return;
          const r = await deleteCategory(deleting.id);
          if (r.ok) toast.success(r.message);
          else {
            toast.error(r.error);
            return false;
          }
        }}
      />
    </>
  );
}

function CategoryDialog({ category, nextOrder, onClose }: { category: AdminCategory | null; nextOrder: number; onClose: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [slugTouched, setSlugTouched] = useState(!!category);
  const [pending, start] = useTransition();
  const form = useForm<CategoryInput>({
    resolver: zodResolver(categorySchema),
    defaultValues: {
      name: category?.name ?? "",
      slug: category?.slug ?? "",
      description: category?.description ?? "",
      icon: category?.icon ?? "calendar",
      sortOrder: category?.sort_order ?? nextOrder,
      isActive: category?.is_active ?? true,
    },
  });
  const { register, handleSubmit, formState, watch, setValue } = form;
  const icon = watch("icon");
  const isActive = watch("isActive");
  const onSubmit = handleSubmit((v) =>
    start(async () => {
      setError(null);
      const r = await saveCategory(category?.id ?? null, v);
      if (r.ok) {
        toast.success(r.message);
        onClose();
      } else {
        setError(r.error);
        applyFieldErrors(form.setError, r.fieldErrors);
      }
    }),
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{category ? "Editar categoría" : "Nueva categoría"}</DialogTitle>
          <DialogDescription>Las categorías aparecen en la página de inicio y en los filtros de búsqueda.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <FormAlert message={error} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Nombre" htmlFor="cat-name" error={formState.errors.name?.message}>
              <Input id="cat-name" autoFocus {...register("name", { onChange: (e) => !slugTouched && setValue("slug", slugify(e.target.value)) })} />
            </Field>
            <Field label="Identificador" htmlFor="cat-slug" error={formState.errors.slug?.message}>
              <Input id="cat-slug" {...register("slug", { onChange: () => setSlugTouched(true) })} />
            </Field>
          </div>
          <Field label="Descripción" htmlFor="cat-desc" optional>
            <Textarea id="cat-desc" rows={2} {...register("description")} />
          </Field>
          <fieldset>
            <legend className="mb-2 text-subhead font-medium">Icono</legend>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_ICON_NAMES.map((name) => {
                const Icon = CATEGORY_ICONS[name];
                return (
                  <button
                    key={name}
                    type="button"
                    aria-label={name}
                    aria-pressed={icon === name}
                    onClick={() => setValue("icon", name)}
                    className={cn(
                      "flex size-10 cursor-pointer items-center justify-center rounded-xl border transition-colors focus-visible:ring-4 focus-visible:ring-ring focus-visible:outline-none",
                      icon === name ? "border-primary bg-primary-tint text-primary" : "border-border-subtle text-secondary-foreground hover:bg-fill/50",
                    )}
                  >
                    <Icon className="size-5" />
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Orden" htmlFor="cat-order" error={formState.errors.sortOrder?.message}>
              <Input id="cat-order" type="number" min={0} {...register("sortOrder", { valueAsNumber: true })} />
            </Field>
            <label className="flex items-center justify-between gap-3 self-end rounded-xl bg-fill/40 px-4 py-2.5 text-callout">
              Visible
              <Switch checked={isActive} onCheckedChange={(v) => setValue("isActive", v)} />
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
            <Button type="submit" loading={pending}>{category ? "Guardar" : "Crear categoría"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
