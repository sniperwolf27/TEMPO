import { DashboardShell } from "@/components/layout/dashboard-shell";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return <DashboardShell area="admin">{children}</DashboardShell>;
}
