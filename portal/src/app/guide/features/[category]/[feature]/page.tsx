import { notFound } from "next/navigation";

import { FeaturePageShell } from "@/components/portal/feature-docs";
import { getFeatureContent } from "@/lib/features";

export const dynamic = "force-dynamic";

export default async function FeatureDetailPage({
  params,
}: {
  params: Promise<{ category: string; feature: string }>;
}) {
  const { category, feature } = await params;
  if (!getFeatureContent(category, feature)) notFound();
  return <FeaturePageShell categoryId={category} featureId={feature} />;
}
