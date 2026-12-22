import { Badge } from "@/components/ui/badge";
import { APPOINTMENT_STATUS, type AppointmentStatus } from "@/lib/constants";

export function StatusBadge({ status, className }: { status: AppointmentStatus; className?: string }) {
  const meta = APPOINTMENT_STATUS[status];
  return (
    <Badge tone={meta.tone} dot className={className}>
      {meta.label}
    </Badge>
  );
}
