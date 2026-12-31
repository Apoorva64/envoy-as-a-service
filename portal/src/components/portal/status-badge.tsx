import { Badge } from "@/components/ui/badge";
import type { StatusSummary } from "@/lib/portal";

export function StatusBadge({ status }: { status: StatusSummary }) {
  if (status.tone === "ok") {
    return (
      <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-700" title={status.title}>
        {status.label}
      </Badge>
    );
  }
  if (status.tone === "error") {
    return (
      <Badge variant="destructive" title={status.title}>
        {status.label}
      </Badge>
    );
  }
  if (status.tone === "warn") {
    return (
      <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700" title={status.title}>
        {status.label}
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" title={status.title}>
      {status.label}
    </Badge>
  );
}
