import type { Metadata } from "next";
import { cookies } from "next/headers";
import NewsDetailPage from "@/features/news/NewsDetailPage";
import { stripHtml } from "@/utils/stripHtml";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const fallback: Metadata = { title: "Truyền thông", robots: { index: false, follow: false } };
  const { id } = await params;
  const token = (await cookies()).get("asia_user_token");
  if (!token) return fallback;

  const backend = (process.env.BACKEND_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000").replace(/\/$/, "");
  try {
    const response = await fetch(`${backend}/user/media/${encodeURIComponent(id)}`, {
      headers: { cookie: `${token.name}=${encodeURIComponent(token.value)}` },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return fallback;
    const { success, data } = await response.json() as {
      success: boolean;
      data?: { title: string; summary?: string; coverImage?: string };
    };
    if (!success || !data?.title) return fallback;
    const description = stripHtml(data.summary ?? "");
    const image = data.coverImage?.trim();
    return {
      ...fallback,
      title: data.title,
      description,
      openGraph: { type: "article", title: data.title, description, images: image ? [image] : [] },
    };
  } catch {
    return fallback;
  }
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <NewsDetailPage key={id} id={id} />;
}
