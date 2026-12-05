"use client";

import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import ProductHeroSlider from "./components/ProductHeroSlider";
import { ArrowRight, Check, Gem, Globe, Leaf, Play, Target, Trophy, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";


/* ── DATA ── */
const stats = [
  { icon: Users, value: "500+", label: "Nhân viên" },
  { icon: Trophy, value: "5+", label: "Thương hiệu sản phẩm" },
  { icon: Globe, value: "50+", label: "Quốc gia" },
  { icon: Leaf, value: "1", label: "Đội ngũ vững mạnh" },
];

const milestones = [
  {
    year: "2016",
    date: "Tháng 02 năm 2016",
    event: "Thành lập công ty, xuất khẩu thành công sang Mỹ",
    desc: "Thành lập công ty và hoàn tất thành công đơn hàng xuất khẩu đầu tiên tại thị trường Mỹ, mở đầu hành trình đưa sản phẩm Việt ra quốc tế.",
    image: "/assets/images/company-overview.png",
  },
  {
    year: "2017 – 2018",
    date: "Năm 2017 – 2018",
    event: "Mở rộng thị trường xuất khẩu",
    desc: "Asia F&B mở rộng hoạt động xuất khẩu sang các thị trường châu Âu, châu Phi và Trung Đông.",
    image: "/assets/images/coconut-calamansi.png",
  },
  {
    year: "2021 – 2022",
    date: "Năm 2021 – 2022",
    event: "Tăng trưởng và mở rộng danh mục sản phẩm",
    desc: "Doanh thu tăng trưởng 200%; danh mục sản phẩm được mở rộng để phục vụ nhiều thị trường và nhu cầu khác nhau.",
    image: "/assets/images/employees-banner.png",
  },
  {
    year: "2023",
    date: "Năm 2023",
    event: "Kết nối B2B và hội chợ quốc tế",
    desc: "Asia F&B tăng cường kết nối B2B trực tiếp và tham gia các hội chợ chuyên ngành tại Mỹ, Pháp, Trung Quốc, Thái Lan cùng nhiều thị trường khác.",
    image: "/assets/images/workplace.png",
  },
  {
    year: "2024",
    date: "Tháng 09 năm 2024",
    event: "Hợp tác cùng nhà máy WANA",
    desc: "Asia F&B hợp tác với nhà máy WANA để mở rộng năng lực cung ứng, đáp ứng nhu cầu ngày càng tăng của thị trường.",
    image: "/assets/images/company-overview.png",
  },
  {
    year: "2026",
    date: "Tháng 01 năm 2026",
    event: "Mở rộng nhà máy và phát triển thương hiệu",
    desc: "Tiếp tục mở rộng nhà máy, đồng hành cùng các thương hiệu có sản phẩm tại những chuỗi bán lẻ lớn như Costco, Walmart, Woolworths và Emart; phát triển Wana, Solavie, M-Coffee, Wizer và Zizi-pop.",
    image: "/assets/images/coconut-calamansi.png",
  },
];




function AboutJourneyHero() {
  return (
    <section className="relative isolate overflow-hidden bg-[#fffdf7]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/images/bannersumenhtamnhin.png"
        alt="Trụ sở Asia Food & Beverage co.ltd và phong cảnh Việt Nam"
        className="absolute inset-x-0 top-0 -z-20 h-full w-full object-cover object-top"
      />
      {/* Text in the 1200px page frame; the min height still follows the screen width so the text stays over the sky of the picture. */}
      <div className="page-container relative flex min-h-[440px] items-start justify-between gap-10 pt-12 lg:min-h-[clamp(380px,27.4vw,560px)] lg:pt-12">
        <div className="max-w-[470px] text-white lg:w-[40%]">
          <p className="mb-5 text-[12px] font-black uppercase tracking-[0.17em] text-[#ffd400]">About Asia</p>
          <h1 className="font-sans text-[42px] font-black uppercase leading-[1.02] tracking-[-0.035em] sm:text-[54px] lg:text-[42px] xl:text-[48px]">
            Hành trình<br />
            <span className="text-[#ffd400]">phát triển</span>
          </h1>
          <p className="mt-6 max-w-[455px] font-sans text-[15px] font-medium leading-[1.55] text-white sm:text-[18px]">
            Cùng nhau tạo ra những sản phẩm tốt hơn vì một cuộc sống khỏe mạnh và bền vững hơn.
          </p>
          <button
            type="button"
            onClick={() => document.getElementById("company-intro-video")?.scrollIntoView({ behavior: "smooth", block: "center" })}
            className="mt-5 inline-flex items-center gap-3 rounded-full border border-white/80 bg-black/20 px-6 py-3 font-sans text-[15px] font-bold text-white shadow-[0_8px_20px_rgba(0,0,0,0.24)] backdrop-blur-sm transition hover:bg-black/35 sm:text-[17px]"
          >
            <Play size={19} className="fill-white" />
            Xem video giới thiệu
          </button>
        </div>

        <div className="hidden w-[210px] rounded-[20px] border border-[#f2e7c6]/70 bg-[#26391f]/45 px-5 py-4 text-center text-white shadow-[0_10px_28px_rgba(0,0,0,0.2)] backdrop-blur-[5px] md:block lg:mr-[1.2%]">
          <span className="mx-auto flex h-[68px] w-[68px] items-center justify-center rounded-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/images/asia-logo.png" alt="Asia Food & Beverage co.ltd" className="h-[66px] w-[66px] object-contain" />
          </span>
          <p className="mt-2.5 font-sans text-[15px] font-extrabold leading-[1.35]">Asia Food &amp; Beverage<br />co.ltd</p>
          <div className="mx-auto mt-3 h-px w-full bg-white/35" />
          <p className="mt-3 font-sans text-[13px] font-medium leading-[1.35] text-white/85">Sức khỏe của bạn<br />là mục tiêu tốt đẹp hơn</p>
        </div>
      </div>

      <div className="page-container relative pb-12 pt-12 lg:pt-8">
        <header className="mt-36 text-center sm:mt-0">
          <div className="flex items-center justify-center gap-4 font-sans text-[10px] font-black uppercase tracking-[0.3em] text-[#125d4d] sm:text-[12px]">
            <span className="h-px w-12 bg-[#c58a32]" />
            Giá trị chúng tôi theo đuổi
            <span className="h-px w-12 bg-[#c58a32]" />
          </div>
          <h2 className="mt-2 font-[Georgia] text-[46px] italic leading-none tracking-[-0.045em] text-[#064e3b] sm:text-[60px] xl:text-[68px]">
            Growing <span className="text-[#ca8414]">Together</span>
          </h2>
          <p className="mt-2 font-[Georgia] text-[15px] text-[#25324a] sm:text-[19px]">Cùng nhau phát triển – Lan tỏa giá trị Việt</p>
        </header>

        {/* Phones: one under the other. md (768px): the intro across, the two cards side by side. lg (992px): three columns. */}
        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:mt-10 lg:grid-cols-[1.12fr_1fr_1.04fr]">
          <article className="px-1 py-2 md:col-span-2 lg:col-span-1 lg:pr-8">
            <h3 className="font-[Cambria] text-[31px] font-black leading-tight text-[#062f27] drop-shadow-[0_1px_1px_rgba(255,255,255,0.65)] lg:text-[28px] xl:text-[32px]">Sứ mệnh &amp; Tầm nhìn</h3>
            <div className="mt-3 h-[3px] w-14 rounded-full bg-[#9b5308]" />
            <p className="mt-4 font-sans text-[15px] font-semibold leading-[1.6] text-[#142f2b] drop-shadow-[0_1px_1px_rgba(255,255,255,0.7)]">
              Chúng tôi kiên định với sứ mệnh kiến tạo giá trị từ những nguyên liệu tự nhiên của Việt Nam và hướng đến tầm nhìn đưa thương hiệu Việt vươn xa trên bản đồ nước giải khát toàn cầu.
            </p>
            <Link href="#" className="mt-4 inline-flex items-center gap-4 rounded-full border-2 border-[#dc932d] bg-white/55 px-6 py-2.5 font-sans text-[15px] font-extrabold text-[#b7650b] shadow-[0_5px_16px_rgba(181,105,20,0.18)] backdrop-blur-[3px] transition hover:border-[#efab45] hover:bg-white/75 hover:text-[#9d5005] lg:text-[16px]">
              Tìm hiểu thêm về chúng tôi
              <ArrowRight size={18} />
            </Link>
          </article>

          <article className="relative overflow-hidden rounded-[18px] border border-[#eadfc8] bg-[#fffdf7]/90 px-7 py-5 shadow-[0_8px_24px_rgba(101,83,47,0.08)] backdrop-blur-[2px] lg:min-h-[270px]">
            <div className="flex items-center gap-5">
              <span className="flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#dfad43] to-[#ae6c08] text-white shadow-md"><Gem size={29} /></span>
              <h3 className="font-[Cambria] text-[26px] font-bold uppercase text-[#13392f] lg:text-[24px]">Sứ mệnh</h3>
            </div>
            <p className="mt-3 font-sans text-[15px] leading-[1.48] text-[#344155]">
              Kiến tạo những sản phẩm nước giải khát chất lượng từ nguồn nguyên liệu đặc trưng của Việt Nam, kết hợp công nghệ, đổi mới sáng tạo và năng lực sản xuất để đáp ứng đa dạng nhu cầu của thị trường trong nước và quốc tế.
            </p>
            <Leaf className="absolute -bottom-6 -right-5 h-32 w-32 rotate-[-18deg] text-[#cdb16b]/45" strokeWidth={1.1} />
          </article>

          <article className="relative overflow-hidden rounded-[18px] border border-[#b9dfd0] bg-[#e9f9f1]/90 px-7 py-5 shadow-[0_8px_24px_rgba(25,99,72,0.08)] backdrop-blur-[2px] lg:min-h-[270px]">
            <div className="flex items-center gap-5">
              <span className="flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#279768] to-[#075944] text-white shadow-md"><Target size={30} /></span>
              <h3 className="font-[Cambria] text-[26px] font-bold uppercase text-[#13392f] lg:text-[24px]">Tầm nhìn</h3>
            </div>
            <p className="mt-3 font-sans text-[15px] leading-[1.48] text-[#344155]">
              Trở thành doanh nghiệp nước giải khát Việt Nam được tin chọn trên thị trường toàn cầu, sở hữu những thương hiệu có bản sắc riêng và đưa sản phẩm, nguyên liệu cùng hương vị Việt Nam đến với người tiêu dùng trên thế giới.
            </p>
          </article>
        </div>

        <div className="mt-5 ml-auto grid max-w-[820px] grid-cols-1 gap-2 rounded-[22px] border border-white/80 bg-white/78 p-3 font-sans text-[14px] font-bold leading-[1.35] text-[#153f34] shadow-[0_14px_38px_rgba(43,73,56,0.2)] backdrop-blur-md md:grid-cols-3 lg:mt-6 lg:text-[15px]">
          <div className="flex min-h-[76px] items-center justify-center gap-4 rounded-2xl px-4 py-3 transition-colors hover:bg-emerald-50/80 md:border-r md:border-[#c8b17d]/70 md:rounded-none">
            <Leaf size={50} className="shrink-0 rounded-full bg-gradient-to-br from-[#087354] to-[#034c3a] p-3 text-white shadow-[0_7px_18px_rgba(4,92,66,0.28)]" />
            <span>Từ Việt Nam<br /><strong className="font-extrabold text-[#087354]">đến thế giới</strong></span>
          </div>
          <div className="flex min-h-[76px] items-center justify-center gap-4 rounded-2xl px-4 py-3 transition-colors hover:bg-emerald-50/80 md:border-r md:border-[#c8b17d]/70 md:rounded-none">
            <Globe size={50} className="shrink-0 rounded-full border-[3px] border-[#087354] bg-white/80 p-2.5 text-[#087354] shadow-[0_7px_18px_rgba(4,92,66,0.16)]" />
            <span className="min-w-0">
              <strong className="block text-[18px] font-black text-[#087354]">50+</strong>
              <span className="block">quốc gia và vùng<br />lãnh&nbsp;thổ</span>
            </span>
          </div>
          <div className="flex min-h-[76px] items-center justify-center gap-4 rounded-2xl px-4 py-3 transition-colors hover:bg-emerald-50/80">
            <Leaf size={50} className="shrink-0 rounded-full border-[3px] border-[#087354] bg-white/80 p-2.5 text-[#087354] shadow-[0_7px_18px_rgba(4,92,66,0.16)]" />
            <span>Nguồn nguyên liệu<br /><strong className="font-extrabold text-[#087354]">thuần Việt</strong></span>
          </div>
        </div>
      </div>
    </section>
  );
}
/* ── PAGE ── */
export default function VeWanaPage() {
  const [activeMilestone, setActiveMilestone] = useState(0);
  const [isCompanyVideoPlaying, setIsCompanyVideoPlaying] = useState(false);
  const companyVideoRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const [timelineStarted, setTimelineStarted] = useState(false);
  const [autoStepping, setAutoStepping] = useState(true);
  const selectedMilestone = milestones[activeMilestone];

  // Start stepping only once the timeline is on screen.
  useEffect(() => {
    const element = timelineRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setTimelineStarted(true);
        observer.disconnect();
      }
    }, { threshold: 0.4 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Move one step right every 3s; stop at the last step (no loop) or once the user picks a step.
  useEffect(() => {
    if (!timelineStarted || !autoStepping || activeMilestone >= milestones.length - 1) return;
    const timer = window.setTimeout(() => setActiveMilestone((index) => Math.min(index + 1, milestones.length - 1)), 3000);
    return () => window.clearTimeout(timer);
  }, [timelineStarted, autoStepping, activeMilestone]);

  useEffect(() => {
    const element = companyVideoRef.current;
    if (!element) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsCompanyVideoPlaying(true);
        observer.disconnect();
      }
    }, { rootMargin: "800px 0px", threshold: 0 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <main className="min-h-screen bg-white">
      <Navbar />

      <AboutJourneyHero />

      <div className="flex flex-col">
      {/* ══════════════════════════════════
          2. ABOUT — White, 2 columns
         ══════════════════════════════════ */}
      <section className="order-2 bg-white py-8 sm:py-10 xl:py-14">
        <div className="page-container">
          <div className="relative isolate overflow-hidden rounded-[26px] bg-white py-3 sm:py-6 lg:py-8">

            {/* Text above the video until lg (992px), side by side from lg. */}
            <div className="relative z-10 grid grid-cols-1 items-start gap-7 lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:gap-10">
              <div className="lg:max-w-[540px]">
                <p className="section-label mb-2">Về chúng tôi</p>
                <h2 className="text-2xl font-black leading-[1.18] text-slate-900 sm:text-[2rem] xl:text-[2.15rem]">
                  ASIA FOOD &amp; BEVERAGE<br />
                  <span className="text-[#16812a]">MANG HƯƠNG VỊ VIỆT NAM ĐẾN THỊ TRƯỜNG THẾ GIỚI</span>
                </h2>
                <p className="mt-5 text-sm font-normal leading-relaxed text-black xl:text-[0.95rem]">
                  Asia F&amp;B chuyên phát triển và phân phối các sản phẩm đồ uống có nguồn gốc từ thiên nhiên cho thị trường trong nước và quốc tế. Từ năm 2016, chúng tôi đã đồng hành cùng hơn 100 thương hiệu tại hơn 50 quốc gia, tích lũy kinh nghiệm từ nghiên cứu công thức, phát triển sản phẩm đến sản xuất, đóng gói và đưa sản phẩm ra thị trường.
                </p>
                <p className="mt-4 text-sm font-normal leading-relaxed text-black xl:text-[0.95rem]">
                  Tại Việt Nam, Asia F&amp;B phát triển thương hiệu Wana với các dòng nước dừa, nước ép trái cây, nước nha đam, nước hạt chia, kombucha và thức uống bổ sung collagen. Trên thị trường quốc tế, Solavie, Wizer, M-Coffee và Zizi-pop mang đến nhiều lựa chọn từ đồ uống có nguồn gốc tự nhiên, thức uống bổ sung khoáng chất và điện giải đến nước có ga và cà phê mang bản sắc Việt Nam.
                </p>
                <p className="mt-4 text-sm font-normal leading-relaxed text-black xl:text-[0.95rem]">
                  Với kinh nghiệm quốc tế và nền tảng sản xuất vững chắc, Asia F&amp;B hướng đến trở thành đối tác đáng tin cậy của các nhà phân phối, hệ thống bán lẻ, đối tác thương mại và doanh nghiệp B2B, cùng phát triển thị trường và đưa những sản phẩm Việt chất lượng đến gần hơn với người tiêu dùng trong nước và thế giới.
                </p>
                <p className="mt-4 text-sm font-bold leading-relaxed text-[#08735b] xl:text-[0.95rem]">
                  Asia F&amp;B – From Vietnam, For the World.
                </p>
                <Link
                  href="#"
                  className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#056a57] px-6 py-3 text-sm font-semibold text-[#d7ee46] shadow-[0_8px_18px_rgba(5,106,87,0.18)] transition-colors hover:bg-[#045847]"
                >
                  Tìm hiểu thêm <ArrowRight size={15} />
                </Link>
              </div>

              <div>
                <div ref={companyVideoRef} id="company-intro-video" className="relative min-h-[245px] overflow-hidden rounded-[20px] shadow-[0_14px_30px_rgba(26,55,32,0.12)] sm:min-h-[300px] xl:min-h-[340px]">
                  {isCompanyVideoPlaying ? (
                    <iframe
                      src="https://www.youtube-nocookie.com/embed/WhKFjee7F5A?autoplay=1&mute=1&loop=1&playlist=WhKFjee7F5A&playsinline=1&rel=0"
                      title="Giới thiệu Asia Food & Beverage co.ltd"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                      allowFullScreen
                      className="absolute inset-0 h-full w-full border-0"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsCompanyVideoPlaying(true)}
                      aria-label="Phát video giới thiệu Asia Food & Beverage co.ltd"
                      className="group absolute inset-0 h-full w-full bg-cover bg-center"
                      style={{ backgroundImage: "url('https://img.youtube.com/vi/WhKFjee7F5A/maxresdefault.jpg')" }}
                    >
                      <span className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-black/15 transition-colors group-hover:from-black/65" />
                      <span className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-2xl bg-red-600 text-white shadow-[0_12px_30px_rgba(0,0,0,0.35)] transition-transform group-hover:scale-110">
                        <Play className="ml-1 h-7 w-7 fill-current" />
                      </span>
                      <span className="absolute inset-x-5 bottom-4 text-left text-sm font-bold text-white drop-shadow-md sm:text-base">
                        Asia Food &amp; Beverage co.ltd – From Vietnam to Global
                      </span>
                    </button>
                  )}
                </div>

                {/* 2 × 2, but all four in a row on md (768–991px) where the video spans the whole width. */}
                <div className="mt-5 grid grid-cols-2 gap-x-5 gap-y-4 border-t border-gray-100 pt-5 md:grid-cols-4 lg:grid-cols-2">
                  {stats.map((s) => {
                    const Icon = s.icon;
                    return (
                      <div key={s.label} className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-50">
                          <Icon size={21} className="text-[#1a7a1a]" />
                        </div>
                        <div>
                          <p className="text-xl font-black leading-none text-[#1a7a1a] sm:text-2xl">{s.value}</p>
                          <p className="mt-1 text-[11px] text-gray-500 sm:text-xs">{s.label}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════
          2.5 PRODUCT HERO SLIDER — Teal bg, WANA watermark, product image
         ══════════════════════════════════ */}
      <div className="order-3"><ProductHeroSlider /></div>

      </div>

      {/* ══════════════════════════════════
          4. TIMELINE — White
         ══════════════════════════════════ */}
      <section className="bg-white py-8 sm:py-12 xl:py-16">
        <div className="page-container">
          <div className="grid min-w-0 grid-cols-1 gap-8 md:gap-10 xl:grid-cols-[280px_minmax(0,1fr)] xl:gap-10">
            <div className="pt-2">
              <p className="section-label mb-3">Hành trình phát triển</p>
              <h2 className="text-2xl font-black leading-tight text-gray-900 sm:text-3xl xl:text-4xl">
                Từ hôm nay đến<br />
                <span className="text-[#1a7a1a]">tương lai</span>
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-gray-500 sm:mt-6">
                Mỗi cột mốc là một bước tiến, đánh dấu sự nỗ lực không ngừng của Asia trong hành trình mang những sản phẩm tốt hơn đến với cộng đồng.
              </p>
              <Link
                href="#"
                className="mt-5 inline-flex sm:mt-7 items-center gap-2 rounded-full bg-[#056a57] px-6 py-3 text-sm font-semibold text-[#d7ee46] transition-colors hover:bg-[#045847]"
              >
                Xem lịch sử <ArrowRight size={15} />
              </Link>
            </div>

            <div ref={timelineRef} className="min-w-0">
              <div role="region" aria-label="Các mốc phát triển của Asia" tabIndex={0} className="overflow-x-auto overscroll-x-contain px-1 pb-3 pt-2 focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#218332]">
                <div className="relative grid min-w-[720px] grid-cols-6 md:min-w-0">
                  <div aria-hidden="true" className="pointer-events-none absolute left-[calc(100%/12)] right-[calc(100%/12)] top-6 h-0.5 bg-[#d9e5dc]">
                    <div
                      className="h-full rounded-full bg-[#218332] transition-[width] duration-700 ease-out motion-reduce:transition-none"
                      style={{ width: `${(activeMilestone / (milestones.length - 1)) * 100}%` }}
                    />
                  </div>
                  {milestones.map((milestone, index) => {
                    const isActive = index === activeMilestone;
                    const isDone = index < activeMilestone;

                    return (
                      <button
                        key={milestone.year}
                        type="button"
                        onClick={() => { setAutoStepping(false); setActiveMilestone(index); }}
                        aria-pressed={isActive}
                        aria-label={`Mốc ${index + 1}: ${milestone.year}${isDone ? " (đã qua)" : ""}`}
                        className="group relative flex min-w-0 flex-col items-center px-1 text-center focus-visible:rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#218332]"
                      >
                        <span
                          className={`relative z-10 flex h-12 w-12 items-center justify-center rounded-full border-[3px] text-sm font-black transition-all duration-500 motion-reduce:transition-none ${
                            isActive
                              ? "scale-110 border-[#218332] bg-white text-[#218332] shadow-[0_0_0_6px_rgba(33,131,50,0.15)]"
                              : isDone
                                ? "border-[#218332] bg-[#218332] text-white"
                                : "border-[#d9e5dc] bg-white text-gray-400 group-hover:border-[#218332] group-hover:text-[#218332]"
                          }`}
                        >
                          {isDone ? (
                            <Check size={20} strokeWidth={3} aria-hidden="true" />
                          ) : (
                            index + 1
                          )}
                        </span>
                        <span className={`mt-3 text-sm font-black transition-colors ${index > activeMilestone ? "text-gray-400" : "text-[#16812a]"}`}>{milestone.year}</span>
                        <span className={`mt-1 max-w-[125px] text-xs leading-snug transition-colors ${isActive ? "text-gray-700" : "text-gray-500"}`}>{milestone.event}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/*
                Same height whichever step is shown: every step's text sits in the same grid cell,
                only the active one visible. Otherwise the steps changing every 3 s made the page
                below jump (iPhone does not hold the reading position when content above changes).
              */}
              <div className="mt-5 grid min-w-0 overflow-hidden sm:mt-8 rounded-2xl bg-[linear-gradient(100deg,#ffffff_0%,#f0f9f0_100%)] shadow-[0_10px_28px_rgba(22,91,35,0.1)] md:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)]">
                <div className="relative aspect-video min-h-[190px] overflow-hidden md:aspect-auto md:min-h-[220px]">
                  <img
                    key={activeMilestone}
                    src={selectedMilestone.image}
                    alt={selectedMilestone.event}
                    className="profile-in-right absolute inset-0 h-full w-full object-cover motion-reduce:animate-none"
                  />
                </div>
                <div className="grid p-4 sm:p-6 md:p-7">
                  {milestones.map((milestone, index) => (
                    <div
                      key={milestone.year}
                      aria-hidden={index === activeMilestone ? undefined : true}
                      className={`col-start-1 row-start-1 ${index === activeMilestone ? "profile-in-right motion-reduce:animate-none" : "invisible"}`}
                    >
                      <p className="text-sm font-bold text-[#16812a]">{milestone.date}</p>
                      <h3 className="mt-1 text-xl font-black text-gray-900">{milestone.event}</h3>
                      <p className="mt-4 text-sm leading-relaxed text-gray-500">{milestone.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <GrowingTogetherBanner />
      <Footer />
    </main>
  );
}

function GrowingTogetherBanner() {
  return (
    <section className="w-full">
      <div className="relative isolate min-h-[280px] overflow-hidden sm:min-h-[320px]">
        <img
          src="/assets/images/company-growth.png"
          alt="Growing Together"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(255,255,255,0.96)_0%,rgba(255,255,255,0.86)_37%,rgba(255,255,255,0.24)_62%,rgba(255,255,255,0.02)_100%)]" />
        <div className="page-container relative z-10 flex min-h-[280px] items-center py-8 sm:min-h-[320px] sm:py-10">
          <div className="max-w-[440px]">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#16812a]">
              Asia – Growing Together
            </p>
            <h2 className="mt-3 text-2xl font-black leading-tight text-slate-900 sm:text-3xl md:text-4xl">
              Cùng nhau kiến tạo<br />
              những giá trị tốt đẹp hơn
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-600 md:text-base">
              Vì một cộng đồng khỏe mạnh, một thế hệ năng động và một tương lai bền vững.
            </p>
            <Link
              href="#"
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#056a57] px-6 py-3 text-sm font-semibold text-[#d7ee46] transition-colors hover:bg-[#045847]"
            >
              Liên hệ hợp tác <ArrowRight size={15} />
            </Link>
          </div>

          <p
            className="absolute right-[9%] top-1/2 hidden -translate-y-1/2 text-right text-5xl leading-[0.85] text-[#075b54] lg:block"
            style={{ fontFamily: "Georgia, serif", fontStyle: "italic" }}
          >
            Growing<br />Together
          </p>
        </div>
      </div>
    </section>
  );
}
