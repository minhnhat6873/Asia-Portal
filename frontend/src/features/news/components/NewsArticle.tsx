"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowUp, Building2, Calendar, ChevronRight, Tag } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { newsArticleHref, type NewsItem } from "@/config/news";
import { RichText } from "@/components/ui/RichText";
import MediaExpiryBadge from "@/components/ui/MediaExpiryBadge";

function NewsRecommendations({ title, items, sidebar = false }: { title: string; items: NewsItem[]; sidebar?: boolean }) {
  if (!items.length) return null;
  return (
    <section className={sidebar ? "" : "mt-10 border-t border-slate-200 pt-7"}>
      <h2 className="text-xl font-extrabold text-[#073d37]">{title}</h2>
      <ul className={`mt-4 grid grid-cols-1 gap-5 md:grid-cols-2 ${sidebar ? "lg:grid-cols-1" : "lg:grid-cols-3"}`}>
        {items.map((entry) => (
          <li key={entry.id} className="min-w-0">
            <Link href={newsArticleHref(entry.id)} className={`group block rounded-xl focus-visible:outline-2 focus-visible:outline-emerald-700 ${sidebar ? "" : "h-full overflow-hidden border border-slate-200 bg-white transition-shadow hover:shadow-md"}`}>
              <div className={`relative aspect-video overflow-hidden bg-slate-100 ${sidebar ? "rounded-xl" : ""}`}>
                <Image src={entry.image} alt="" fill sizes="(min-width: 1440px) 336px, (min-width: 992px) 30vw, (min-width: 768px) 45vw, 100vw" className="object-cover" />
              </div>
              <div className={sidebar ? "pt-2.5" : "p-4"}>
                <h3 className="break-words text-sm font-bold text-slate-900 group-hover:text-[#087a43]">{entry.title}</h3>
                {!sidebar && <p className="mt-2 text-xs text-slate-500">{entry.date}</p>}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function NewsArticle({ item, latest, related }: { item: NewsItem; latest: NewsItem[]; related: NewsItem[] }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    if (!heading.current) return;
    const observer = new IntersectionObserver(([entry]) => setShowBackToTop(entry.boundingClientRect.bottom < 0));
    observer.observe(heading.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="mx-auto w-full max-w-[1464px] px-4 pb-12 pt-6 sm:px-6 sm:pb-16 lg:pt-8">
      <nav aria-label="Đường dẫn trang" className="mb-5 flex min-w-0 items-center gap-2 text-xs text-slate-500 sm:text-sm">
        <Link href="/user/news" className="shrink-0 hover:text-[#087a43]">Truyền thông</Link>
        <ChevronRight size={14} aria-hidden="true" className="shrink-0" />
        <span aria-current="page" className="truncate" title={item.title}>{item.title}</span>
      </nav>

      <article>
        <header>
          <h1 ref={heading} className="break-words text-[clamp(1.6rem,4vw,2.5rem)] font-extrabold leading-tight tracking-tight text-slate-900">{item.title}</h1>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-slate-600">
            <span className="inline-flex items-center gap-1.5"><Calendar size={16} aria-hidden="true" />{item.date}</span>
            {item.author && <span className="inline-flex items-center gap-1.5"><Building2 size={16} aria-hidden="true" />{item.author}</span>}
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#087a43]"><Tag size={15} aria-hidden="true" />{item.category}</span>
            <MediaExpiryBadge isExpired={item.isExpired} />
          </div>
        </header>

        {item.coverImage && (
          <div className="relative mt-6 aspect-video overflow-hidden rounded-2xl bg-slate-100">
            <Image src={item.coverImage} alt={item.title} fill priority sizes="(min-width: 1464px) 1416px, 100vw" className="object-cover" />
          </div>
        )}
        <div className={`mt-8 grid gap-8 lg:mt-10 xl:gap-14 ${latest.length ? "lg:grid-cols-[minmax(0,1fr)_minmax(240px,24%)]" : ""}`}>
          <div className={`min-w-0 space-y-5 ${latest.length ? "" : "max-w-[860px]"}`}>
            {item.excerpt && <p className="border-l-4 border-emerald-500 pl-4 text-base font-semibold leading-[1.75] text-slate-800">{item.excerpt}</p>}
            {item.content.trim() && <RichText
              html={item.content}
              demoteTopHeading
              className="rich-content overflow-x-auto text-base leading-[1.75] text-slate-700 [&>p:first-child]:mt-0 [&_figcaption]:mt-2 [&_figcaption]:text-center [&_figcaption]:text-sm [&_figcaption]:text-slate-500 [&_figure]:my-5 [&_h2]:mt-8 [&_h3]:mt-6 [&_img]:mx-auto [&_img]:rounded-xl [&_th]:bg-slate-50"
            />}
          </div>
          {latest.length > 0 && <aside className="min-w-0 border-t border-slate-200 pt-6 lg:sticky lg:top-[105px] lg:max-h-[calc(100dvh-121px)] lg:self-start lg:overflow-y-auto lg:border-0 lg:pt-0">
            <NewsRecommendations title="Tin mới nhất" items={latest} sidebar />
          </aside>}
        </div>
      </article>

      <NewsRecommendations title="Tin liên quan" items={related} />

      {showBackToTop && <button type="button" aria-label="Lên đầu trang" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" })} className="fixed bottom-5 right-5 z-30 grid h-11 w-11 place-items-center rounded-full bg-emerald-700 text-white shadow-lg hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
        <ArrowUp size={20} aria-hidden="true" />
      </button>}
    </div>
  );
}
