import { DashboardShell } from "@/components/layout/dashboard-shell";

export default function AccountLayout({ children }: LayoutProps<"/account">) {
  return <DashboardShell area="account">{children}</DashboardShell>;
}
