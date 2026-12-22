"use client";

import { useState, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { deleteAccount } from "@/actions/auth";
import { FormAlert } from "@/components/auth/auth-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";

export function DeleteAccountCard() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Eliminar cuenta</CardTitle>
          <CardDescription>
            Borra tu cuenta y tu perfil. Tus próximas citas se cancelarán. Los negocios conservan el registro de las citas que ya
            tuviste con ellos.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <Button variant="destructive-ghost" onClick={() => setOpen(true)}>
          <Trash2 /> Eliminar mi cuenta
        </Button>
      </CardContent>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>¿Eliminar tu cuenta para siempre?</DialogTitle>
            <DialogDescription>No se puede deshacer. Escribe tu contraseña para confirmar.</DialogDescription>
          </DialogHeader>
          <form
            id="delete-account"
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              start(async () => {
                setError(null);
                const result = await deleteAccount(password);
                if (result && !result.ok) setError(result.error);
              });
            }}
          >
            <FormAlert message={error} />
            <Field label="Contraseña" htmlFor="delete-password">
              <Input id="delete-password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          </form>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button form="delete-account" type="submit" variant="destructive" loading={pending} disabled={!password}>
              Eliminar cuenta
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
