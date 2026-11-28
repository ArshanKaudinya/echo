import type { MetadataRoute } from "next";
import { getMessages } from "@/i18n/messages";

const CANVAS = "#faf8f3";

export default function manifest(): MetadataRoute.Manifest {
  const { shell } = getMessages("en");
  return {
    name: shell.appName,
    short_name: shell.appName,
    description: shell.description,
    start_url: "/",
    display: "standalone",
    background_color: CANVAS,
    theme_color: CANVAS,
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
