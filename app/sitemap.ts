import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://cinemaflow-senlie.vercel.app";
  return [{ url: base, lastModified: new Date(), changeFrequency: "daily", priority: 1 }];
}
