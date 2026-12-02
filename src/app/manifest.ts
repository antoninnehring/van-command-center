import type { MetadataRoute } from "next";
import { at } from "@/lib/base-path";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Victron Dashboard", short_name: "Victron", start_url: at("/"), display: "standalone",
    background_color: "#070402", theme_color: "#070402",
    icons: [
      { src: at("/icon-192.png"), sizes: "192x192", type: "image/png" },
      { src: at("/icon-512.png"), sizes: "512x512", type: "image/png" },
    ],
  };
}
