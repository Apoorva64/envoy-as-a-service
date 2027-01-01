import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, ExternalLink, UserRound } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Logo, PortalNav } from "@/components/portal/chrome";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { guideHref, getGuideContent, groupedGuidePages } from "@/lib/guide";
import { cn } from "@/lib/utils";

export function GuideShell({ slug }: { slug: string }) {
  const content = getGuideContent(slug);
  if (!content) notFound();
  const { page, manifest, markdown } = content;
  const pages = manifest.pages;
  const index = pages.findIndex((item) => item.slug === page.slug);
  const previous = index > 0 ? pages[index - 1] : undefined;
  const next = index >= 0 && index < pages.length - 1 ? pages[index + 1] : undefined;
  const groups = groupedGuidePages(manifest);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-3 px-4 py-3 sm:px-6 lg:h-16 lg:flex-nowrap lg:px-8">
          <Logo />
          <PortalNav active="guide" />
          <Badge variant="outline" className="hidden gap-1 sm:inline-flex">
            <BookOpen className="size-3" />
            Guide
          </Badge>
          <div className="ml-auto flex items-center gap-2">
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

      <main className="mx-auto grid w-full max-w-[1440px] flex-1 items-start gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)] lg:px-8">
        <aside className="lg:sticky lg:top-20 lg:z-30 lg:max-h-[calc(100vh-10rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:pr-1 [scrollbar-width:thin]">
          <div className="rounded-xl border bg-card p-3 shadow-sm">
            <div className="px-2 pb-2">
              <div className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Documentation
              </div>
              <div className="mt-0.5 text-sm font-semibold">{manifest.title}</div>
            </div>
            <nav aria-label="Guide pages" className="grid gap-4">
              {groups.map((group) => (
                <div key={group.group}>
                  <div className="px-2 pb-1 text-[0.65rem] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.group}
                  </div>
                  <div className="grid gap-0.5">
                    {group.pages.map((item) => {
                      const active = item.slug === page.slug;
                      return (
                        <Link
                          key={item.slug}
                          href={guideHref(item)}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex items-start gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors",
                            active
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:bg-muted hover:text-foreground",
                          )}
                        >
                          <span className="mt-0.5 shrink-0">
                            {item.role === "Everyone" ? (
                              <BookOpen className="size-3.5" />
                            ) : (
                              <UserRound className="size-3.5" />
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block font-medium leading-snug">{item.title}</span>
                            <span className={cn("mt-0.5 block text-[0.65rem] leading-snug", active ? "text-primary-foreground/75" : "text-muted-foreground")}>
                              {item.role}
                            </span>
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </div>
          <p className="mt-3 px-1 text-[0.68rem] leading-relaxed text-muted-foreground">
            Source files live in the repository <code className="font-mono">guide/</code> folder and are mounted into
            the Portal at <code className="font-mono">/guide</code>.
          </p>
        </aside>

        <article className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="font-mono text-[0.68rem]">
              {page.group}
            </Badge>
            <Badge variant="outline" className="text-[0.68rem]">
              {page.role}
            </Badge>
          </div>
          <p className="mb-5 max-w-3xl text-sm leading-relaxed text-muted-foreground">{page.description}</p>
          <Card className="gap-0 py-0">
            <CardContent className="guide-prose px-5 py-6 sm:px-8 sm:py-8">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
            </CardContent>
          </Card>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            {previous ? (
              <Link
                href={guideHref(previous)}
                className="inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-xs font-medium transition-colors hover:bg-muted"
              >
                <ArrowLeft className="size-3.5" />
                {previous.title}
              </Link>
            ) : (
              <span />
            )}
            {next ? (
              <Link
                href={guideHref(next)}
                className="inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-xs font-medium transition-colors hover:bg-muted"
              >
                {next.title}
                <ArrowRight className="size-3.5" />
              </Link>
            ) : null}
          </div>
        </article>
      </main>

      <footer className="border-t bg-muted/20">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-muted-foreground sm:px-6 lg:px-8">
          <span>{manifest.title} · {manifest.pages.length} flows and tutorials</span>
          <Link href="/" className="hover:text-foreground">
            Edge Platform Portal
          </Link>
        </div>
      </footer>
    </div>
  );
}
