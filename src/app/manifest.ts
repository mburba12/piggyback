import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Piggyback",
    short_name: "Piggyback",
    description: "Piggyback on trips already happening.",
    start_url: "/home",
    display: "standalone",
    orientation: "portrait",
    background_color: "#fbf3e4",
    theme_color: "#e8456b",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
