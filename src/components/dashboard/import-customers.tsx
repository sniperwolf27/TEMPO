"use client";

import { useRef, useState, useTransition } from "react";
import { FileUp, Upload } from "lucide-react";
import { toast } from "sonner";
import { importCustomers } from "@/actions/business";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Row = { fullName: string; email: string; phone: string; notes: string };

const HEADERS: Record<keyof Row, string[]> = {
  fullName: ["nombre", "nombre completo", "cliente", "name", "full name"],
  email: ["correo", "correo electrónico", "email", "e-mail", "mail"],
  phone: ["teléfono", "telefono", "móvil", "movil", "celular", "whatsapp", "phone"],
  notes: ["notas", "nota", "observaciones", "notes"],
};

/** Minimal CSV parser: quoted fields, "" escapes, comma / semicolon / tab separators. */
function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = [";", "\t", ","].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim()));
}

function toRows(table: string[][]): Row[] | string {
  const [header, ...body] = table;
  if (!header) return "El archivo está vacío.";
  const norm = header.map((h) => h.trim().toLowerCase().replace(/^\uFEFF/, ""));
  const col = Object.fromEntries(
    (Object.keys(HEADERS) as (keyof Row)[]).map((k) => [k, norm.findIndex((h) => HEADERS[k].includes(h))]),
  ) as Record<keyof Row, number>;
  if (col.fullName < 0) return "No encontramos la columna «Nombre». Revisa la primera fila del archivo.";
  return body
    .map((r) => ({
      fullName: (r[col.fullName] ?? "").trim(),
      email: col.email >= 0 ? (r[col.email] ?? "").trim() : "",
      phone: col.phone >= 0 ? (r[col.phone] ?? "").trim() : "",
      notes: col.notes >= 0 ? (r[col.notes] ?? "").trim() : "",
    }))
    .filter((r) => r.fullName);
}

export function ImportCustomers({ businessId }: { businessId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const read = async (file: File) => {
    setError(null);
    if (file.size > 2 * 1024 * 1024) return setError("El archivo pesa más de 2 MB.");
    const parsed = toRows(parseCsv(await file.text()));
    if (typeof parsed === "string") return setError(parsed);
    if (!parsed.length) return setError("No encontramos clientes en el archivo.");
    setRows(parsed);
  };

  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Upload /> Importar
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) {
            setRows(null);
            setError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Importar clientes</DialogTitle>
            <DialogDescription>
              Sube un archivo CSV (en Excel o Google Sheets: Archivo → Descargar → CSV). La primera fila debe tener los títulos:
              <strong> Nombre</strong>, y si los tienes, <strong>Correo</strong>, <strong>Teléfono</strong> y <strong>Notas</strong>.
              Los clientes con un correo o teléfono que ya exista se omiten.
            </DialogDescription>
          </DialogHeader>
          {rows ? (
            <div className="rounded-xl bg-fill/50 p-4 text-callout">
              <div className="font-medium">{rows.length} clientes listos para importar</div>
              <ul className="mt-2 grid gap-0.5 text-footnote text-secondary-foreground">
                {rows.slice(0, 4).map((r, i) => (
                  <li key={i} className="truncate">
                    {r.fullName}
                    {r.phone && ` · ${r.phone}`}
                    {r.email && ` · ${r.email}`}
                  </li>
                ))}
                {rows.length > 4 && <li>y {rows.length - 4} más…</li>}
              </ul>
            </div>
          ) : (
            <Button variant="secondary" size="lg" className="h-24 flex-col border border-dashed border-border" onClick={() => input.current?.click()}>
              <FileUp /> Elegir archivo CSV
            </Button>
          )}
          {error && <p role="alert" className="text-footnote text-destructive">{error}</p>}
          <input
            ref={input}
            type="file"
            accept=".csv,text/csv,text/plain"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void read(f);
              e.target.value = "";
            }}
          />
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button
              disabled={!rows}
              loading={pending}
              onClick={() =>
                rows &&
                start(async () => {
                  const result = await importCustomers(businessId, rows);
                  if (result.ok && result.data) {
                    toast.success(`${result.data.created} clientes importados`, {
                      description: result.data.skipped ? `${result.data.skipped} ya existían o no eran válidos.` : undefined,
                    });
                    setOpen(false);
                    setRows(null);
                  } else if (!result.ok) toast.error(result.error);
                })
              }
            >
              Importar {rows ? rows.length : ""}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
