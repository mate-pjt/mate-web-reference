import type { Metadata } from "next";
import { siteConfig } from "@/lib/site";

type PublicPageMetadataInput = {
  title: string;
  description: string;
  path: string;
};

export const shareImage = {
  url: "/images/share-thumbnail.png",
  width: 1200,
  height: 630,
  alt: "새로운 입찰의 시작",
};

export const noIndexRobots: Metadata["robots"] = {
  index: false,
  follow: false,
  googleBot: {
    index: false,
    follow: false,
  },
};

export function createPublicPageMetadata({
  title,
  description,
  path,
}: PublicPageMetadataInput): Metadata {
  return {
    title,
    description,
    alternates: {
      canonical: path,
    },
    openGraph: {
      title,
      description,
      url: path,
      siteName: siteConfig.name,
      images: [shareImage],
      locale: "ko_KR",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}
