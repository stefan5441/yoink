import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "yoink",
    short_name: "yoink",
    description: "Every open job in Slovenia at IT companies hiring here, read daily from their own careers pages.",
    start_url: "/",
    display: "standalone",
    theme_color: "#6C2BD9",
    background_color: "#6C2BD9",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
