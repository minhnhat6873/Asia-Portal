import { redirect } from "next/navigation";
import { newsArticleHref } from "@/config/news";
import NewsPage from "@/features/news/NewsPage";

export default async function Page({ searchParams }: { searchParams: Promise<{ article?: string | string[] }> }) {
  const { article } = await searchParams;
  const id = typeof article === "string" ? article.trim() : "";
  if (id && id !== "." && id !== "..") redirect(newsArticleHref(id));
  return <NewsPage />;
}
