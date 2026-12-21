import { PageSkeleton } from "@/components/layout/page-skeleton";
import { Suspense } from "react";
import type { Metadata } from "next";
import { ProfileForm } from "@/components/account/profile-form";
import { PageHeader } from "@/components/ui/page-header";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Profile" };

export default function ProfilePage() {
  return (
    <Suspense fallback={<PageSkeleton variant="form" />}>
      <ProfilePageContent />
    </Suspense>
  );
}

async function ProfilePageContent() {
  const profile = await requireUser("/account/profile");
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Profile"
        description="How you appear to the businesses you book with."
      />
      <ProfileForm
        userId={profile.id}
        email={profile.email}
        defaults={{
          fullName: profile.full_name,
          phone: profile.phone ?? "",
          timezone: profile.timezone,
          avatarUrl: profile.avatar_url ?? "",
        }}
      />
    </div>
  );
}
