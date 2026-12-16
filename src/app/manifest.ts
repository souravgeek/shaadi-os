import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

export default function manifest(): MetadataRoute.Manifest {
  return { name: BRAND.name, short_name: BRAND.short, description: BRAND.tagline, start_url: "/", display: "standalone", background_color: "#faf6ef", theme_color: "#faf6ef", icons: [] };
}
