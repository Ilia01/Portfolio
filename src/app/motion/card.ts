import type { Metadata } from "next";

/** What a link to one of the pages looks like when it's shared. */
export const card = (title: string, description: string): Metadata => ({
  openGraph: {
    type: "website",
    siteName: "Ilia Goginashvili",
    title,
    description,
    images: {
      url: "/motion/opengraph-image.png",
      width: 1200,
      height: 630,
      alt: "The motion sheet: a flour sack leaping across the page, drawn in eleven stages with his path marked in red.",
    },
  },
  twitter: { card: "summary_large_image", title, description },
});
