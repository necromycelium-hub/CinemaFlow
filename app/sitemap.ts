import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://" + (process.env.VERCEL_PROJECT_PRODUCTION_URL || "cinemaflow-theta.vercel.app");
  return [{ url: base, lastModified: new Date(), changeFrequency: "daily", priority: 1 }];
}
