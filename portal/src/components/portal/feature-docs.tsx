import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, ExternalLink, LibraryBig } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Logo, PortalNav } from "@/components/portal/chrome";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { featureHref, getFeatureCatalogue, getFeatureContent, type FeatureCategory } from "@/lib/features";
import { cn } from "@/lib/utils";

const STATUS_TONE: Record<string, string> = {
  available: "border-emerald-200 bg-emerald-50 text-emerald-700",
  limited: "border-amber-200 bg-amber-50 text-amber-700",
  admin: "border-blue-200 bg-blue-50 text-blue-700",
  planned: "border-slate-200 bg-slate-100 text-slate-700",
};

function StatusBadge({ status, label }: { status: string; label?: string }) {
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap text-[0.68rem]", STATUS_TONE[status] ?? STATUS_TONE.planned)}>
      {label ?? status}
    </Badge>
  );
}

function DocsHeader() {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:h-16 lg:flex-nowrap lg:px-8">
        <Logo />
        <PortalNav active="guide" />
        <Badge variant="outline" className="hidden gap-1 sm:inline-flex">
          <BookOpen className="size-3" />
          Feature docs
        </Badge>
        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/guide"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium transition-colors hover:bg-muted"
          >
            Guide overview
          </Link>
          <Link
            href="/"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-medium transition-colors hover:bg-muted"
          >
            Open Portal
            <ExternalLink className="size-3.5" />
          </Link>
        </div>
      </div>
    </header>
  );
}

function CategorySidebar({
  categories,
  currentCategory,
}: {
  categories: FeatureCategory[];
  currentCategory?: string;
}) {
  return (
    <div className="rounded-xl border bg-card p-3 shadow-sm">
      <Link
          href="/guide/features"
          className={cn(
            "flex items-start gap-2 rounded-lg px-2 py-2 text-xs font-medium transition-colors",
            !currentCategory ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <LibraryBig className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Feature catalogue
            <span className={cn("mt-0.5 block text-[0.65rem] font-normal", !currentCategory ? "text-primary-foreground/75" : "text-muted-foreground")}>
              All categories and statuses
            </span>
          </span>
        </Link>
        <div className="my-2 border-t" />
        <nav aria-label="Feature categories" className="grid gap-0.5">
          {categories.map((category) => {
            const active = category.id === currentCategory;
            return (
              <Link
                key={category.id}
                href={currentCategory ? `/guide/features#${category.id}` : `#${category.id}`}
                className={cn(
                  "flex items-start justify-between gap-2 rounded-lg px-2 py-1.5 text-[0.72rem] transition-colors",
                  active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <span className="min-w-0 leading-snug">
                  <span className="mr-1 font-mono text-[0.65rem]">{category.number}.</span>
                  {category.title}
                </span>
                <span className="shrink-0 font-mono text-[0.65rem] tabular-nums">{category.featureCount}</span>
              </Link>
            );
          })}
        </nav>
      </div>
  );
}

function StatusLegend({ statuses }: { statuses: Array<{ id: string; label: string; description: string }> }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {statuses.map((status) => (
        <div key={status.id} className="rounded-xl border bg-card p-3">
          <div className="flex items-center gap-2">
            <StatusBadge status={status.id} label={status.label} />
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{status.description}</p>
        </div>
      ))}
    </div>
  );
}

export function FeatureIndexShell() {
  const catalogue = getFeatureCatalogue();
  const allFeatures = catalogue.categories.flatMap((category) => category.features);
  const counts = new Map<string, number>();
  for (const feature of allFeatures) counts.set(feature.status, (counts.get(feature.status) ?? 0) + 1);

  return (
    <div className="flex min-h-screen flex-col">
      <DocsHeader />
      <main className="mx-auto grid w-full max-w-[1440px] flex-1 items-start gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:px-8">
        <aside className="lg:sticky lg:top-20 lg:z-30 lg:max-h-[calc(100vh-10rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:pr-1 [scrollbar-width:thin]">
          <CategorySidebar categories={catalogue.categories} />
        </aside>
        <article className="min-w-0 space-y-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="font-mono text-[0.68rem]">
                Feature reference
              </Badge>
              <Badge variant="outline" className="font-mono text-[0.68rem]">
                {allFeatures.length} features · {catalogue.categories.length} categories
              </Badge>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{catalogue.title}</h1>
            <p className="max-w-4xl text-sm leading-relaxed text-muted-foreground">{catalogue.description}</p>
            <p className="max-w-4xl text-xs leading-relaxed text-muted-foreground">
              Source: <code className="font-mono">alb-featires.md</code>, rendered from{" "}
              <code className="font-mono">guide/features/</code>. Each feature has its own page with status, platform mapping,
              configuration example or target design and guardrails.
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {catalogue.statuses.map((status) => (
                <Badge key={status.id} variant="outline" className={cn("gap-1 font-mono text-[0.68rem]", STATUS_TONE[status.id])}>
                  {status.label}: {counts.get(status.id) ?? 0}
                </Badge>
              ))}
            </div>
            <StatusLegend statuses={catalogue.statuses} />
          </div>

          {catalogue.categories.map((category) => (
            <section key={category.id} id={category.id} className="scroll-mt-24 space-y-3">
              <div className="space-y-1.5">
                <h2 className="text-xl font-semibold tracking-tight">
                  <span className="mr-2 font-mono text-base text-muted-foreground">{category.number}.</span>
                  {category.title}
                </h2>
                <p className="max-w-4xl text-sm leading-relaxed text-muted-foreground">{category.intro}</p>
              </div>
              <Card className="gap-0 overflow-hidden py-0">
                <CardContent className="px-0">
                  <Table>
                    <TableHeader className="bg-muted/30">
                      <TableRow className="hover:bg-transparent">
                        {["Feature", "Status", "AWS / ALB equivalent", "Platform implementation"].map((header) => (
                          <TableHead key={header} className="px-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            {header}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {category.features.map((feature) => (
                        <TableRow key={feature.id} className="align-top">
                          <TableCell className="px-4 py-2.5 align-top whitespace-normal">
                            <Link
                              href={featureHref(category.id, feature.id)}
                              className="text-sm font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
                            >
                              {feature.title}
                            </Link>
                          </TableCell>
                          <TableCell className="px-4 py-2.5 align-top">
                            <StatusBadge status={feature.status} label={feature.statusLabel} />
                          </TableCell>
                          <TableCell className="px-4 py-2.5 align-top whitespace-normal font-mono text-[0.7rem] text-muted-foreground">
                            {feature.aws}
                          </TableCell>
                          <TableCell className="px-4 py-2.5 align-top whitespace-normal font-mono text-[0.7rem] text-muted-foreground">
                            {feature.implementation}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </section>
          ))}
        </article>
      </main>
      <footer className="border-t bg-muted/20">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
          <span>{catalogue.title}</span>
          <Link href="/guide" className="hover:text-foreground">
            Edge Platform Guide
          </Link>
        </div>
      </footer>
    </div>
  );
}

export function FeaturePageShell({ categoryId, featureId }: { categoryId: string; featureId: string }) {
  const content = getFeatureContent(categoryId, featureId);
  if (!content) notFound();
  const { catalogue, category, feature, markdown, previous, next } = content;
  return (
    <div className="flex min-h-screen flex-col">
      <DocsHeader />
      <main className="mx-auto grid w-full max-w-[1440px] flex-1 items-start gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:px-8">
        <aside className="space-y-4 lg:sticky lg:top-20 lg:z-30 lg:max-h-[calc(100vh-10rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:pr-1 [scrollbar-width:thin]">
          <CategorySidebar categories={catalogue.categories} currentCategory={category.id} />
          <div className="rounded-xl border bg-card p-3 shadow-sm">
            <div className="px-1 pb-1.5 text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
              {category.title}
            </div>
            <div className="grid max-h-[360px] gap-0.5 overflow-y-auto pr-1">
              {category.features.map((item) => {
                const active = item.id === feature.id;
                return (
                  <Link
                    key={item.id}
                    href={featureHref(category.id, item.id)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "rounded-md px-2 py-1 text-[0.7rem] leading-snug transition-colors",
                      active ? "bg-primary text-primary-foreground font-medium" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {item.title}
                  </Link>
                );
              })}
            </div>
          </div>
        </aside>

        <article className="min-w-0">
          <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Link href="/guide" className="hover:text-foreground">
              Guide
            </Link>
            <span>/</span>
            <Link href="/guide/features" className="hover:text-foreground">
              Feature catalogue
            </Link>
            <span>/</span>
            <Link href={`/guide/features#${category.id}`} className="hover:text-foreground">
              {category.title}
            </Link>
            <span>/</span>
            <span className="text-foreground">{feature.title}</span>
          </nav>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <StatusBadge status={feature.status} label={feature.statusLabel} />
            <Badge variant="secondary" className="font-mono text-[0.68rem]">
              Category {category.number}
            </Badge>
            <Badge variant="outline" className="font-mono text-[0.68rem]">
              {feature.implementation}
            </Badge>
          </div>
          <Card className="gap-0 py-0">
            <CardContent className="guide-prose px-5 py-6 sm:px-8 sm:py-8">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
            </CardContent>
          </Card>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            {previous ? (
              <Link
                href={featureHref(previous.category.id, previous.feature.id)}
                className="inline-flex max-w-[48%] items-center gap-2 rounded-lg border bg-background px-3 py-2 text-xs font-medium transition-colors hover:bg-muted"
              >
                <ArrowLeft className="size-3.5 shrink-0" />
                <span className="truncate">{previous.feature.title}</span>
              </Link>
            ) : (
              <span />
            )}
            {next ? (
              <Link
                href={featureHref(next.category.id, next.feature.id)}
                className="inline-flex max-w-[48%] items-center gap-2 rounded-lg border bg-background px-3 py-2 text-xs font-medium transition-colors hover:bg-muted"
              >
                <span className="truncate">{next.feature.title}</span>
                <ArrowRight className="size-3.5 shrink-0" />
              </Link>
            ) : null}
          </div>
        </article>
      </main>
      <footer className="border-t bg-muted/20">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
          <span>
            {category.title} · {feature.title}
          </span>
          <Link href="/guide/features" className="hover:text-foreground">
            Feature catalogue
          </Link>
        </div>
      </footer>
    </div>
  );
}
