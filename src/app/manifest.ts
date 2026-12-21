import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/utils";

export default function manifest(): MetadataRoute.Manifest {
  return { name: APP_NAME, short_name: APP_NAME, start_url: "/dashboard", display: "standalone", background_color: "#f4f6fb", theme_color: "#1f3fae", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] };
}
