import { notFound } from "next/navigation";

import { GuideShell } from "@/components/portal/guide-shell";
import { getGuidePage } from "@/lib/guide";

export const dynamic = "force-dynamic";

export default async function GuideDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!getGuidePage(slug)) notFound();
  return <GuideShell slug={slug} />;
}
