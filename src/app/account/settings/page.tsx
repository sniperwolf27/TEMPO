import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Suspense } from "react";
import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { signOut } from "@/actions/auth";
import { ChangePasswordForm } from "@/components/account/change-password-form";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="form" />}>
      <SettingsPageContent />
    </Suspense>
  );
}

async function SettingsPageContent() {
  const profile = await requireUser("/account/settings");
  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader title="Settings" className="mb-0 sm:mb-2" />
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>
              Choose light, dark, or follow your device.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ThemeToggle />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Password</CardTitle>
            <CardDescription>Signed in as {profile.email}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Notifications</CardTitle>
            <CardDescription>
              Booking confirmations, changes and reminders appear in the bell
              menu. Email delivery requires an email provider to be configured
              by the platform (see README).
            </CardDescription>
          </div>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Sign out</CardTitle>
            <CardDescription>Sign out of Tempo on this device.</CardDescription>
          </div>
          <form action={signOut}>
            <Button type="submit" variant="secondary">
              <LogOut /> Sign out
            </Button>
          </form>
        </CardHeader>
      </Card>
    </div>
  );
}
