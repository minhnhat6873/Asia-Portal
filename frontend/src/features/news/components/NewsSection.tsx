"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { newsCategories, NewsItem } from "@/config/news";
import { getPublicMedia } from "@/services/media.service";
import MediaExpiryBadge from "@/components/ui/MediaExpiryBadge";
import { ArrowRight, Calendar, User, ChevronLeft, ChevronRight, Search, ArrowDownUp, LayoutGrid, Newspaper, Users, Megaphone, RotateCcw, GraduationCap } from "lucide-react";
import { RichText } from "@/components/ui/RichText";
import { normalizeSearchText } from "@/utils/normalizeSearchText";
import { ArticleReaderModal } from "@/features/admin/dashboard/components/ArticleReaderModal";
import type { MediaPost } from "@/features/admin/dashboard/types";

interface Props {
  preview?: boolean;
  articleId?: string | null;
}

function SearchBox({ query, onChange }: { query: string; onChange: (value: string) => void }) {
  return (
    <form
      onSubmit={(event) => event.preventDefault()}
      role="search"
      aria-label="Tìm kiếm tin tức"
      className="flex w-full min-w-0 items-center rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-[#dbe9e0] transition focus-within:ring-2 focus-within:ring-[#16894a] lg:max-w-xl"
    >
      <Search size={20} aria-hidden="true" className="mx-2 shrink-0 text-[#0d7c49] sm:mx-3" />
      <input
        type="search"
        value={query}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Bạn muốn tìm tin gì?"
        aria-label="Từ khóa tin tức"
        className="w-full min-w-0 flex-1 bg-transparent py-2.5 text-sm text-[#16241a] outline-none placeholder:text-slate-400"
      />
      <button type="submit" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#087a43] px-3 text-sm font-bold text-white transition-colors hover:bg-[#066838] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a43] sm:px-5">
        Tìm kiếm <ArrowRight size={16} aria-hidden="true" className="hidden sm:block" />
      </button>
    </form>
  );
}

function FeaturedEvent({ item, onSelect }: { item: NewsItem; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="group mb-12 grid w-full cursor-pointer grid-cols-1 items-center gap-6 text-left md:grid-cols-[1.1fr_1fr]"
    >
      <div className="relative h-80 overflow-hidden rounded-xl md:h-[420px]">
        <Image
          src={item.image}
          alt={item.title}
          fill
          priority
          sizes="(min-width: 1200px) 600px, (min-width: 768px) 50vw, 100vw"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
      </div>
      <div className="md:pr-6">
        <span className={`mb-3 inline-block rounded-full px-2.5 py-1 text-xs font-semibold leading-none ${categoryBadgeClass[item.category]}`}>
          {item.category}
        </span>
        <h3 className="mb-3 text-2xl font-black leading-tight text-[#16241a] sm:text-3xl lg:text-4xl">{item.title}</h3>
        {item.isExpired && (
          <div className="mb-4">
            <MediaExpiryBadge isExpired />
          </div>
        )}
        <RichText html={item.excerpt} className="mb-4 line-clamp-3 text-sm leading-relaxed text-gray-500 [&_p]:my-0" />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium text-slate-500">
          <span className="inline-flex shrink-0 items-center gap-2"><Calendar size={16} aria-hidden="true" />{item.date}</span>
          <span aria-hidden="true" className="hidden h-4 w-px bg-slate-300 sm:block" />
          <span className="inline-flex items-center gap-2"><User size={16} className="shrink-0" aria-hidden="true" />{item.author}</span>
        </div>
      </div>
    </button>
  );
}

const categoryIcons: Record<string, typeof LayoutGrid> = {
  "Tất cả": LayoutGrid,
  "Sự kiện": Calendar,
  "Tin tức": Newspaper,
  "Nhân sự": Users,
  "Thông báo": Megaphone,
  "Đào Tạo": GraduationCap,
};

const categoryBadgeClass: Record<string, string> = {
  "Sự kiện": "badge-event",
  "Tin tức": "badge-news",
  "Nhân sự": "badge-hr",
  "Thông báo": "badge-announce",
  "Đào Tạo": "badge-training",
};

function HomeNewsPreview({ items, onSelect }: { items: NewsItem[]; onSelect: (item: NewsItem) => void }) {
  const [activeIndex, setActiveIndex] = useState(0);
  if (!items.length) return null;
  const currentIndex = activeIndex % items.length;
  const featured = items[currentIndex];
  const sideItems = items.filter((_, index) => index !== currentIndex);
  const renderSide = (item: NewsItem) => (
    <button key={item.id} type="button" onClick={() => onSelect(item)} className="group relative min-h-52 w-full overflow-hidden rounded-2xl text-left shadow-md transition hover:-translate-y-1 hover:shadow-lg lg:min-h-0">
      <Image src={item.image} alt={item.title} fill sizes="(min-width: 1200px) 290px, (min-width: 992px) 25vw, (min-width: 768px) 50vw, 100vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
      <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-semibold ${categoryBadgeClass[item.category] ?? "badge-news"}`}>{item.category}</span>
      <div className="absolute inset-x-0 bottom-0 p-4 text-white">
        <h3 className="line-clamp-2 text-base font-bold leading-snug">{item.title}</h3>
        <MediaExpiryBadge isExpired={item.isExpired} />
        <p className="mt-2 text-sm text-white/80">{item.date}</p>
      </div>
    </button>
  );
  return (
    <div className="grid gap-5 lg:h-[490px] lg:grid-cols-[minmax(0,3fr)_minmax(0,1fr)] lg:items-stretch">
      <div className="group relative min-h-[360px] min-w-0 overflow-hidden rounded-2xl shadow-md lg:min-h-0">
        <Image src={featured.image} alt={featured.title} fill sizes="(min-width: 1200px) 860px, (min-width: 992px) 75vw, 100vw" className="object-cover transition-transform duration-500 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
        <button type="button" onClick={() => onSelect(featured)} aria-label={`Xem chi tiết ${featured.title}`} className="absolute inset-0 z-10 w-full focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-white" />
        <span className={`absolute left-5 top-5 rounded-full px-3 py-1.5 text-sm font-semibold ${categoryBadgeClass[featured.category] ?? "badge-news"}`}>{featured.category}</span>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 p-5 text-white sm:p-7">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="flex items-center gap-2 text-sm text-white/85"><Calendar aria-hidden="true" className="h-4 w-4" />{featured.date}</p>
            <MediaExpiryBadge isExpired={featured.isExpired} />
          </div>
          <h3 className="mt-2 text-xl font-bold leading-snug sm:text-2xl">{featured.title}</h3>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
            <button type="button" onClick={() => onSelect(featured)} className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-emerald-800 hover:bg-emerald-50">Xem chi tiết <ArrowRight aria-hidden="true" className="h-4 w-4" /></button>
            {items.length > 1 && <div className="pointer-events-auto flex items-center gap-2">
              {items.map((item, index) => <button key={item.id} type="button" onClick={() => setActiveIndex(index)} aria-label={`Xem tin ${index + 1}`} aria-pressed={index === currentIndex} className={`h-2.5 w-2.5 rounded-full ${index === currentIndex ? "bg-white" : "bg-white/40 hover:bg-white/70"}`} />)}
              <button type="button" aria-label="Tin trước" onClick={() => setActiveIndex((currentIndex + items.length - 1) % items.length)} className="ml-2 grid h-10 w-10 place-items-center rounded-full bg-white/20 hover:bg-white/30"><ChevronLeft aria-hidden="true" className="h-5 w-5" /></button>
              <button type="button" aria-label="Tin tiếp theo" onClick={() => setActiveIndex((currentIndex + 1) % items.length)} className="grid h-10 w-10 place-items-center rounded-full bg-white/20 hover:bg-white/30"><ChevronRight aria-hidden="true" className="h-5 w-5" /></button>
            </div>}
          </div>
        </div>
      </div>
      {/* Below the big story: one under the other on phones, side by side from md (768px); to its right from lg (992px). */}
      <div className="grid gap-5 md:grid-cols-2 lg:min-h-0 lg:grid-cols-1 lg:grid-rows-2">{sideItems.slice(0, 2).map(renderSide)}</div>
    </div>
  );
}

function parsePublishDate(value: string): number {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  if (!match) return 0;
  const [, day, month, year] = match;
  return new Date(Number(year), Number(month) - 1, Number(day)).getTime();
}

export default function NewsSection({ preview = false, articleId = null }: Props) {
  const appliedArticleRef = useRef<string | null>(null);
  const [news, setNews] = useState<NewsItem[]>([]);
  const [featuredNews, setFeaturedNews] = useState<NewsItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState("Tất cả");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null);
  const [readerNews, setReaderNews] = useState<NewsItem | null>(null);

  useEffect(() => {
    if (preview || !articleId) {
      appliedArticleRef.current = null;
      return;
    }
    if (appliedArticleRef.current === articleId) return;
    const item = news.find((entry) => String(entry.id) === articleId);
    if (!item) return;
    appliedArticleRef.current = articleId;
    queueMicrotask(() => {
      setSelectedNews(item);
      setReaderNews(item);
    });
  }, [articleId, news, preview]);

  const loadNews = useCallback(async (signal?: AbortSignal) => {
    try {
      const [result, featuredResult] = await Promise.all([
        getPublicMedia({ limit: 100, sort: "latest" }, signal),
        // Up to 3 highlights; the server fills missing places with the newest posts.
        getPublicMedia({ limit: 3, featured: true }, signal),
      ]);
      setNews(result.items);
      setFeaturedNews(featuredResult.items);
      setReaderNews((current) => current ? [...result.items, ...featuredResult.items].find((item) => item.id === current.id) ?? null : null);
      setSelectedNews((current) => current ? result.items.find((item) => item.id === current.id) ?? null : null);
      setLoadError(null);
    } catch (error) {
      if (!signal?.aborted) {
        setNews([]);
        setFeaturedNews([]);
        setLoadError(error instanceof Error ? error.message : "Không thể tải tin tức.");
      }
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => void loadNews(controller.signal));
    const refresh = () => { if (document.visibilityState === "visible") void loadNews(controller.signal); };
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [loadNews]);

  const filtered = news.filter(
    (n) => activeCategory === "Tất cả" || n.category === activeCategory
  );

  const displayed = preview ? featuredNews : filtered;
  const searched = displayed.filter((item) => {
    const query = normalizeSearchText(searchQuery);
    return !query || normalizeSearchText(item.title).includes(query) || normalizeSearchText(item.excerpt).includes(query);
  });
  const sortedItems = preview ? searched : [...searched].sort((first, second) => {
    const difference = parsePublishDate(second.date) - parsePublishDate(first.date);
    return sortOrder === "newest" ? difference : -difference;
  });
  const isSearching = searchQuery.trim() !== "";
  // The reset button can only be pressed once something is actually filtered.
  const hasActiveFilters = searchQuery.trim() !== "" || activeCategory !== newsCategories[0];
  const clearFilters = () => {
    setSearchQuery("");
    setActiveCategory(newsCategories[0]);
  };

  const openArticle = (item: NewsItem) => {
    setSelectedNews(item);
    setReaderNews(item);
  };
  // Keep search results in the grid instead of the featured layout.
  const showFeatured = !preview && !isSearching && activeCategory === newsCategories[0];
  const featuredEvent = showFeatured
    ? featuredNews[0] ?? null
    : null;
  const gridItems = featuredEvent ? sortedItems.filter((item) => item.id !== featuredEvent.id) : sortedItems;
  const selectedItem =
    !preview && selectedNews && sortedItems.some((item) => item.id === selectedNews.id)
      ? selectedNews
      : null;

  return (
    <section className={preview ? "overflow-x-clip bg-white py-8 sm:py-12 xl:py-16" : "overflow-x-clip bg-white pb-8 sm:pb-12 xl:pb-16"}>
        {/* Header: picture across the whole width (outside the page frame, so no 100vw that also counts the scrollbar). */}
        {!preview && (
          <div className="relative mb-8 h-56 w-full overflow-hidden sm:h-64 xl:h-75">
            <Image
              src="/assets/images/truyenthong1.png"
              alt="Tin tức và truyền thông"
              fill
              priority
              sizes="100vw"
              className="object-cover"
              style={{ objectPosition: "60% center" }}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/65 via-black/25 to-transparent" />
            <div className="page-container relative z-10 flex h-full items-center">
              <div className="max-w-[430px]">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.28em] text-[#f5c800] sm:text-xs">
                  Asia Stories
                </p>
                <h1 className="mt-2 text-3xl font-black leading-[1.08] tracking-[-0.035em] text-white sm:text-4xl md:text-5xl">
                  Asia Food &amp; Beverage co.ltd
                </h1>
                <p className="mt-3 text-xl font-black leading-tight text-[#f5c800] sm:text-2xl md:text-3xl">
                  Tin tức &amp; Truyền thông
                </p>
              </div>
            </div>
          </div>
        )}
      <div className="page-container">
        <div className={preview ? "mb-7 flex flex-col items-start gap-4 sm:mb-10 sm:flex-row sm:items-end sm:justify-between sm:gap-6" : "hidden"}>
          <div className="max-w-2xl">
            <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.28em] text-[#16894a] sm:mb-3 sm:text-xs">
              Asia Stories
            </p>
            <h2 className="text-3xl font-black leading-[1.05] tracking-[-0.035em] text-[#073d37] sm:text-4xl xl:text-5xl">
              Tin tức &amp; Truyền thông
            </h2>
            <p className={preview ? "mt-3 max-w-xl text-sm font-medium leading-relaxed text-slate-500 sm:mt-4 sm:text-base xl:text-lg" : "hidden"}>
              Cập nhật những hoạt động, sự kiện và câu chuyện<br className="hidden md:block" /> mới nhất tại Á Châu.
            </p>
          </div>
          {preview && (
            <Link
              href="/user/news"
              className="inline-flex shrink-0 items-center gap-2 text-sm font-bold sm:mb-1 sm:gap-3 sm:text-base text-[#0c5743] transition-colors hover:text-[#16894a] md:text-lg"
            >
              Xem tất cả <ArrowRight size={22} strokeWidth={2.5} />
            </Link>
          )}
        </div>
        {/* News discovery menu (full page only) */}
        {!preview && (
          <div className="mb-9 overflow-hidden rounded-3xl bg-white shadow-[0_12px_40px_-16px_rgba(7,61,55,0.18)] ring-1 ring-[#dce9e1]">
            <div className="flex flex-col gap-5 bg-gradient-to-br from-[#edf7ef] via-[#f7faf7] to-white p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
              <div className="flex items-center gap-3.5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#073d37] text-[#f5c800] shadow-sm">
                  <Newspaper size={23} aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-lg font-extrabold tracking-tight text-[#073d37] sm:text-xl">Khám phá tin tức</h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 sm:text-sm">Kết nối với những câu chuyện tại Á Châu</p>
                </div>
              </div>
              <SearchBox query={searchQuery} onChange={setSearchQuery} />
            </div>
            <div className="px-5 pb-4 pt-5 sm:px-6">
              {/*
                Fixed places, so nothing moves when a category is picked: a grid (2 columns on
                phones, 3 from sm, all 6 in a row from xl), every chip keeps room for the count,
                and the clear button is always there (greyed out while nothing is filtered).
              */}
              <div role="group" aria-label="Danh mục tin tức" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
                {newsCategories.map((category) => {
                  const Icon = categoryIcons[category] ?? Newspaper;
                  const isActive = activeCategory === category;
                  // Only the chip matching the active category shows a number: the result count
                  // after BOTH the category and the search keyword. The others keep the space empty.
                  return (
                    <button
                      key={category}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setActiveCategory(category)}
                      className={`flex min-h-11 min-w-0 items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a43] sm:gap-2.5 sm:px-4 ${isActive ? "bg-[#087a43] text-white shadow-[0_4px_12px_rgba(8,122,67,0.18)]" : "bg-[#f5f7f6] text-slate-600 hover:bg-[#edf7ef] hover:text-[#087a43]"}`}
                    >
                      <Icon size={17} aria-hidden="true" className="shrink-0" />
                      <span className="min-w-0 truncate">{category}</span>
                      <span
                        aria-label={isActive ? `${sortedItems.length} bài viết` : undefined}
                        aria-hidden={isActive ? undefined : true}
                        className={`ml-auto flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md px-1 text-[11px] font-bold ${isActive ? "bg-white/20 text-white" : "invisible"}`}
                      >
                        {isActive ? sortedItems.length : 0}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#e2ebe5] pt-3">
                <button
                  type="button"
                  onClick={() => setSortOrder((current) => current === "newest" ? "oldest" : "newest")}
                  aria-pressed={sortOrder === "oldest"}
                  aria-label={`Sắp xếp theo ngày đăng: ${sortOrder === "newest" ? "Mới nhất" : "Cũ nhất"}. Bấm để đổi thứ tự.`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#f5f7f6] px-3 text-sm font-semibold text-slate-600 transition-colors hover:bg-[#edf7ef] hover:text-[#087a43] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a43] sm:gap-2.5 sm:px-4"
                >
                  <ArrowDownUp size={17} aria-hidden="true" className="text-[#087a43]" />
                  {sortOrder === "newest" ? "Mới nhất" : "Cũ nhất"}
                </button>
                <button
                  type="button"
                  onClick={clearFilters}
                  disabled={!hasActiveFilters}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border-green-100 bg-green-50 px-3 py-2.5 text-sm font-bold text-[#087a43] shadow-[0_2px_8px_rgba(15,73,45,0.06)] transition-colors hover:bg-green-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#087a43] disabled:bg-[#f5f7f6] disabled:text-slate-400 disabled:shadow-none sm:gap-2.5 sm:px-4"
                >
                  <RotateCcw size={17} aria-hidden="true" /> Xóa tất cả bộ lọc
                </button>
              </div>
            </div>
          </div>
        )}
        {/* News Grid */}
        {isLoading && <div role="status" className="mb-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"><span className="sr-only">Đang tải tin tức...</span>{[0, 1, 2].map((item) => <div key={item} aria-hidden="true" className="h-64 animate-pulse rounded-2xl bg-slate-100" />)}</div>}
        {!isLoading && loadError && <div role="alert" className="mb-8 rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-sm text-rose-700"><p>{loadError}</p><button type="button" onClick={() => { setIsLoading(true); void loadNews(); }} className="mt-3 rounded-xl bg-rose-600 px-4 py-2 font-bold text-white">Thử lại</button></div>}
        {featuredEvent && (
          <FeaturedEvent item={featuredEvent} onSelect={() => openArticle(featuredEvent)} />
        )}
        {preview ? (sortedItems.length ? <HomeNewsPreview items={sortedItems} onSelect={openArticle} /> : !isLoading && !loadError ? <p className="py-8 text-center text-sm text-slate-500">Chưa có bài đăng nổi bật.</p> : null) : <div>
          <div
          // Phones 1 column, 2 from sm (576px), 3 from lg (992px).
          className={`grid grid-cols-1 gap-4 sm:gap-5 ${
            preview ? "md:grid-cols-2 xl:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3"
          }`}
        >
            {gridItems.map((item, index) => (
              <div
                key={item.id}
                id={`news-card-${item.id}`}
                onClick={preview ? undefined : () => openArticle(item)}
                className={`group relative h-56 sm:h-64 scroll-mt-24 cursor-pointer overflow-hidden rounded-2xl shadow-md transition-all hover:-translate-y-1 hover:shadow-xl ${preview && index === 0 ? "xl:col-span-2" : ""} ${!preview && selectedItem?.id === item.id ? "ring-2 ring-[#087a43] ring-offset-4" : ""}`}
              >
                {preview && (
                  <Link
                    href={`/user/news?article=${encodeURIComponent(String(item.id))}`}
                    scroll={false}
                    aria-label={item.title}
                    className="absolute inset-0 z-10 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[#f5c800]"
                  />
                )}
                <Image
                  src={item.image}
                  alt={item.title}
                  fill
                  sizes={preview && index === 0 ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 1200px) 380px, (min-width: 992px) 33vw, (min-width: 576px) 50vw, 100vw"}
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                {/* Overlay */}
                <div className="news-overlay absolute inset-0" />

                {/* Content */}
                <div className="absolute inset-0 flex flex-col justify-between p-5">
                  {/* Top: badge */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`inline-block text-xs px-2.5 py-1 rounded-full font-semibold ${categoryBadgeClass[item.category]}`}>
                      {item.category}
                    </span>
                    <MediaExpiryBadge isExpired={item.isExpired} />
                  </div>

                  {/* Bottom: title + date */}
                  <div>
                    <h3 className={`mb-2 line-clamp-2 font-bold leading-snug text-white ${preview && index === 0 ? "text-lg" : "text-sm"}`}>
                      {item.title}
                    </h3>
                    <div className="flex items-center justify-between">
                      <span className="text-white/70 text-xs">{item.date}</span>
                      <div className="w-7 h-7 bg-[#f5c800] rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <ChevronRight size={14} className="text-gray-900" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>}

        {readerNews && <ArticleReaderModal
          post={{
            id: String(readerNews.id),
            title: readerNews.title,
            category: readerNews.category,
            summary: readerNews.summaryHtml ?? readerNews.excerpt,
            content: readerNews.content,
            coverImage: readerNews.image,
            authorDepartment: readerNews.author,
            publishDate: readerNews.date,
            expiryDate: readerNews.expiryDate,
            publishIndefinitely: readerNews.publishIndefinitely,
            isExpired: readerNews.isExpired,
            status: "published",
          } satisfies MediaPost}
          onClose={() => setReaderNews(null)}
          showAdminActions={false}
        />}

        {/* No results */}
        {!isLoading && !loadError && searched.length === 0 && (
          <div className="text-center py-16 text-gray-400">
            <p>Không có bài viết nào trong danh mục này</p>
          </div>
        )}

      </div>

    </section>
  );
}
