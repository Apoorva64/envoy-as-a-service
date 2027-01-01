import fs from "node:fs";
import path from "node:path";

import { guideDirectory } from "./guide";

export interface FeatureStatus {
  id: string;
  label: string;
  description: string;
}

export interface FeatureEntry {
  id: string;
  title: string;
  aws: string;
  implementation: string;
  status: string;
  statusLabel: string;
  file: string;
}

export interface FeatureCategory {
  number: number;
  id: string;
  title: string;
  intro: string;
  featureCount: number;
  features: FeatureEntry[];
}

export interface FeatureCatalogue {
  title: string;
  description: string;
  statuses: FeatureStatus[];
  categories: FeatureCategory[];
}

export interface FeatureContent {
  catalogue: FeatureCatalogue;
  category: FeatureCategory;
  feature: FeatureEntry;
  markdown: string;
  previous?: { category: FeatureCategory; feature: FeatureEntry };
  next?: { category: FeatureCategory; feature: FeatureEntry };
}

export function getFeatureCatalogue(): FeatureCatalogue {
  const raw = fs.readFileSync(path.join(guideDirectory(), "features", "catalogue.json"), "utf8");
  return JSON.parse(raw) as FeatureCatalogue;
}

export function getFeatureContent(categoryId: string, featureId: string): FeatureContent | undefined {
  const catalogue = getFeatureCatalogue();
  const category = catalogue.categories.find((item) => item.id === categoryId);
  if (!category) return undefined;
  const index = category.features.findIndex((item) => item.id === featureId);
  if (index < 0) return undefined;
  const feature = category.features[index];
  const flat = catalogue.categories.flatMap((cat) => cat.features.map((item) => ({ category: cat, feature: item })));
  const flatIndex = flat.findIndex((item) => item.category.id === categoryId && item.feature.id === featureId);
  const filePath = path.resolve(guideDirectory(), "features", feature.file);
  const featuresDir = path.resolve(guideDirectory(), "features");
  if (!filePath.startsWith(`${featuresDir}${path.sep}`)) {
    throw new Error(`Invalid feature doc path ${feature.file}`);
  }
  return {
    catalogue,
    category,
    feature,
    markdown: fs.readFileSync(filePath, "utf8"),
    previous: flatIndex > 0 ? flat[flatIndex - 1] : undefined,
    next: flatIndex >= 0 && flatIndex < flat.length - 1 ? flat[flatIndex + 1] : undefined,
  };
}

export function featureHref(categoryId: string, featureId: string): string {
  return `/guide/features/${categoryId}/${featureId}`;
}
