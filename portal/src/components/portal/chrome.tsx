"use client";

import Link from "next/link";
import { BookOpen, Boxes, Building2, KeyRound, Layers3, ShieldCheck } from "lucide-react";

import { cn } from "@/lib/utils";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
        <Layers3 className="size-5" />
      </div>
      {compact ? null : (
        <div className="leading-tight">
          <div className="text-sm font-semibold tracking-tight">Edge Platform</div>
          <div className="text-[0.68rem] font-medium uppercase tracking-[0.16em] text-muted-foreground">Portal</div>
        </div>
      )}
    </div>
  );
}

export function IdentityPill({
  bearer,
  name,
  detail,
}: {
  bearer: boolean;
  name: string;
  detail: string;
}) {
  const initial = name.trim().charAt(0).toUpperCase() || "U";
  return (
    <div className="hidden items-center gap-2 rounded-full border bg-muted/40 py-1 pl-1 pr-3 md:flex">
      <span className="flex size-7 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
        {bearer ? <KeyRound className="size-3.5" /> : initial}
      </span>
      <div className="max-w-44 leading-tight xl:max-w-60">
        <div className="flex items-center gap-1.5 truncate text-xs font-medium">
          <span className="truncate">{name}</span>
          <span className="shrink-0 rounded bg-background px-1 py-px text-[0.6rem] font-semibold uppercase tracking-wide text-muted-foreground ring-1 ring-border">
            {bearer ? "Bearer" : "OIDC"}
          </span>
        </div>
        <div className="truncate text-[0.68rem] text-muted-foreground" title={detail}>
          {detail || (bearer ? "Kubernetes token" : "Signed in")}
        </div>
      </div>
    </div>
  );
}


export type PortalSection = "namespace" | "tenant" | "admin" | "guide";

const SECTION_LINKS: Array<{ key: PortalSection; href: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: "namespace", href: "/namespace", label: "Namespace", icon: Boxes },
  { key: "tenant", href: "/tenant", label: "Tenant", icon: Building2 },
  { key: "admin", href: "/admin", label: "Admin", icon: ShieldCheck },
  { key: "guide", href: "/guide", label: "Guide", icon: BookOpen },
];

export function PortalNav({ active, className }: { active: PortalSection; className?: string }) {
  return (
    <nav aria-label="Portal views" className={cn("inline-flex items-center gap-1 rounded-lg border bg-muted/40 p-1", className)}>
      {SECTION_LINKS.map((item) => {
        const Icon = item.icon;
        const isActive = item.key === active;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
              isActive
                ? "bg-background text-foreground shadow-sm ring-1 ring-border"
                : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
            )}
          >
            <Icon className="size-3.5" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
