import fs from "node:fs";
import path from "node:path";

export interface GuidePage {
  slug: string;
  file: string;
  title: string;
  description: string;
  group: string;
  role: string;
}

export interface GuideManifest {
  title: string;
  description: string;
  pages: GuidePage[];
}

export interface GuideContent {
  page: GuidePage;
  manifest: GuideManifest;
  markdown: string;
}

export function guideDirectory(): string {
  const candidates = [
    process.env.GUIDE_DIR,
    path.join(process.cwd(), "guide"),
    path.resolve(process.cwd(), "..", "guide"),
  ].filter((candidate): candidate is string => Boolean(candidate));
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, "manifest.json"))) return candidate;
  }
  throw new Error(
    `Guide content directory not found (checked ${candidates.join(", ")}). Set GUIDE_DIR or mount ./guide into the Portal container.`,
  );
}

export function getGuideManifest(): GuideManifest {
  const raw = fs.readFileSync(path.join(guideDirectory(), "manifest.json"), "utf8");
  const parsed = JSON.parse(raw) as GuideManifest;
  if (!parsed || !Array.isArray(parsed.pages) || !parsed.pages.length) {
    throw new Error("Guide manifest is missing pages");
  }
  return parsed;
}

export function getGuidePage(slug: string): GuidePage | undefined {
  return getGuideManifest().pages.find((page) => page.slug === slug);
}

export function getGuideContent(slug: string): GuideContent | undefined {
  const manifest = getGuideManifest();
  const page = manifest.pages.find((candidate) => candidate.slug === slug);
  if (!page) return undefined;
  const dir = guideDirectory();
  const filePath = path.resolve(dir, page.file);
  if (!filePath.startsWith(`${path.resolve(dir)}${path.sep}`)) {
    throw new Error(`Invalid guide file path for ${slug}`);
  }
  return { page, manifest, markdown: fs.readFileSync(filePath, "utf8") };
}

export function guideHref(page: GuidePage): string {
  return page.slug === "overview" ? "/guide" : `/guide/${page.slug}`;
}

export function groupedGuidePages(manifest: GuideManifest): Array<{ group: string; pages: GuidePage[] }> {
  const groups: Array<{ group: string; pages: GuidePage[] }> = [];
  for (const page of manifest.pages) {
    const existing = groups.find((item) => item.group === page.group);
    if (existing) existing.pages.push(page);
    else groups.push({ group: page.group, pages: [page] });
  }
  return groups;
}
