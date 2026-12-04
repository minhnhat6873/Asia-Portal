"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import Footer from "@/components/layout/Footer";
import Navbar from "@/components/layout/Navbar";
import type { NewsItem } from "@/config/news";
import { ApiError } from "@/services/api";
import { getPublicMedia, getPublicMediaById } from "@/services/media.service";
import NewsArticle from "./components/NewsArticle";

export default function NewsDetailPage({ id }: { id: string }) {
  const [item, setItem] = useState<NewsItem | null>(null);
  const [latest, setLatest] = useState<NewsItem[]>([]);
  const [related, setRelated] = useState<NewsItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    let inFlight = false;
    const refresh = () => {
      if (inFlight) return;
      inFlight = true;
      void getPublicMediaById(id, controller.signal).then(async (post) => {
        if (controller.signal.aborted) return;
        setItem(post);
        setError(null);
        setIsLoading(false);

        const [recent, category] = await Promise.allSettled([
          getPublicMedia({ limit: 4, sort: "latest" }, controller.signal),
          getPublicMedia({ limit: 10, sort: "latest", category: post.category }, controller.signal),
        ]);
        if (controller.signal.aborted) return;
        const excluded = new Set([String(post.id)]);
        const select = (items: NewsItem[], limit: number) => {
          const selected: NewsItem[] = [];
          for (const entry of items) {
            const entryId = String(entry.id);
            if (excluded.has(entryId)) continue;
            selected.push(entry);
            excluded.add(entryId);
            if (selected.length === limit) break;
          }
          return selected;
        };
        setLatest(select(recent.status === "fulfilled" ? recent.value.items : [], 3));
        setRelated(select(category.status === "fulfilled" ? category.value.items : [], 6));
      }).catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setItem(null);
          setError(reason instanceof ApiError && reason.status === 404 ? "Bài viết không tồn tại." : reason instanceof Error ? reason.message : "Không thể tải bài viết.");
        }
      }).finally(() => { inFlight = false; if (!controller.signal.aborted) setIsLoading(false); });
    };
    refresh();
    const refreshWhenVisible = () => { if (document.visibilityState === "visible") refresh(); };
    const timer = window.setInterval(refreshWhenVisible, 60_000);
    window.addEventListener("focus", refreshWhenVisible);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener("focus", refreshWhenVisible); };
  }, [id]);

  return (
    <main className="min-h-screen bg-white">
      <Navbar />
      {isLoading ? (
        <div role="status" aria-label="Đang tải bài viết" className="mx-auto max-w-4xl space-y-5 px-4 py-10 motion-safe:animate-pulse">
          <div className="h-5 w-40 rounded bg-slate-100" />
          <div className="h-12 w-4/5 rounded bg-slate-100" />
          <div className="aspect-video rounded-2xl bg-slate-100" />
        </div>
      ) : item ? <NewsArticle item={item} latest={latest} related={related} /> : (
        <div className="mx-auto max-w-4xl px-4 py-24 text-center">
          <h1 role="alert" className="text-2xl font-black text-slate-900">{error}</h1>
          <Link href="/user/news" className="mt-5 inline-block rounded-full bg-emerald-700 px-5 py-3 font-bold text-white">Quay lại danh sách</Link>
        </div>
      )}
      <Footer />
    </main>
  );
}
