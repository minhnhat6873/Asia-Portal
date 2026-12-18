"use client";

import { Lora } from "next/font/google";
import Image from "next/image";
import { Building2, Factory, Globe2, Handshake, Store, TrendingUp, type LucideIcon } from "lucide-react";
import { Fragment, useEffect, useRef, type CSSProperties } from "react";
import styles from "./GrowthTimeline.module.css";

const serif = Lora({ subsets: ["latin", "vietnamese"], weight: "700", display: "swap" });

type TagGroup = { label: string; items: string[]; filled?: boolean };

type Milestone = {
  year: string;
  date: string;
  heading: string;
  text: string;
  icon: LucideIcon;
  /** Optional illustration (4:3 works best). Without it the card shows the icon panel. */
  image?: string;
  /** Part of `text` to highlight with a count-up, e.g. "200%". */
  countUp?: string;
  tags?: TagGroup[];
};

const milestones: Milestone[] = [
  {
    year: "2016",
    date: "Tháng 02 năm 2016",
    heading: "Thành lập & đơn hàng đầu tiên",
    text: "Thành lập công ty, đơn hàng đầu tiên xuất khẩu thành công tại thị trường Mỹ.",
    icon: Building2,
  },
  {
    year: "2017 – 2018",
    date: "Năm 2017 – 2018",
    heading: "Vươn ra ba châu lục",
    text: "Asia F&B bắt đầu mở rộng thị trường xuất khẩu sang thị trường châu Âu, châu Phi, Trung Đông.",
    icon: Globe2,
  },
  {
    year: "2021 – 2022",
    date: "Năm 2021 – 2022",
    heading: "Tăng trưởng vượt bậc",
    text: "Tăng trưởng doanh thu đạt 200%, mở rộng danh mục sản phẩm phục vụ nhiều thị trường khác nhau.",
    icon: TrendingUp,
    countUp: "200%",
  },
  {
    year: "2023",
    date: "Năm 2023",
    heading: "Khẳng định vị thế quốc tế",
    text: "Khẳng định vị trí Asia F&B ở quốc tế thông qua hoạt động kết nối B2B trực tiếp và tham gia các sự kiện hội chợ chuyên ngành tại Mỹ, Pháp, Trung Quốc, Thái Lan,...",
    icon: Handshake,
    tags: [{ label: "Hội chợ", items: ["Mỹ", "Pháp", "Trung Quốc", "Thái Lan"] }],
  },
  {
    year: "2024",
    date: "Tháng 09 năm 2024",
    heading: "Hợp tác nhà máy WANA",
    text: "Asia F&B hợp tác với nhà máy WANA, để mở rộng năng lực cung ứng đáp ứng nhu cầu ngày càng gia tăng.",
    icon: Factory,
  },
  {
    year: "2026",
    date: "Tháng 01 năm 2026",
    heading: "Mở rộng & phát triển thương hiệu",
    text: "Tiếp tục mở rộng nhà máy, là đối tác của các thương hiệu lớn đang bán vào các chuỗi siêu thị lớn như Costco, Walmart, Woolworths, Emart. Phát triển mở rộng các thương hiệu Wana, Solavie, M-Coffee, Wizer và Zizi-pop.",
    icon: Store,
    tags: [
      { label: "Siêu thị", items: ["Costco", "Walmart", "Woolworths", "Emart"] },
      { label: "Thương hiệu", items: ["Wana", "Solavie", "M-Coffee", "Wizer", "Zizi-pop"], filled: true },
    ],
  },
];

/** Where the growing line's tip sits, as a share of the viewport height. */
const TRIGGER = 0.6;

function renderText(milestone: Milestone) {
  if (!milestone.countUp) return milestone.text;
  const [before, after] = milestone.text.split(milestone.countUp);
  return (
    <>
      {before}
      <strong className={styles.count} data-count={milestone.countUp}>{milestone.countUp}</strong>
      {after}
    </>
  );
}

export default function GrowthTimeline() {
  const sectionRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const list = listRef.current;
    const track = trackRef.current;
    if (!section || !list || !track) return;

    const items = Array.from(list.querySelectorAll<HTMLElement>("[data-item]"));
    const dots = items.map((item) => item.querySelector<HTMLElement>("[data-dot]")!);
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    section.dataset.ready = "true";

    // The line runs from the first dot to the last one.
    const measure = () => {
      const listTop = list.getBoundingClientRect().top;
      const centre = (dot: HTMLElement) => {
        const rect = dot.getBoundingClientRect();
        return rect.top + rect.height / 2 - listTop;
      };
      const top = centre(dots[0]);
      track.style.top = `${top}px`;
      track.style.height = `${Math.max(0, centre(dots[dots.length - 1]) - top)}px`;
    };

    let frame = 0;
    const update = () => {
      frame = 0;
      const trigger = window.innerHeight * TRIGGER;
      const rect = track.getBoundingClientRect();
      const progress = rect.height > 0 ? Math.min(1, Math.max(0, (trigger - rect.top) / rect.height)) : 0;
      track.style.setProperty("--progress", progress.toFixed(4));
      dots.forEach((dot) => {
        const box = dot.getBoundingClientRect();
        const reached = box.top + box.height / 2 <= trigger + 1;
        if (reached !== (dot.dataset.reached === "true")) dot.dataset.reached = String(reached);
      });
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    const runCount = (item: HTMLElement) => {
      const counter = item.querySelector<HTMLElement>("[data-count]");
      if (!counter) return;
      const target = Number.parseInt(counter.dataset.count ?? "0", 10);
      const suffix = (counter.dataset.count ?? "").replace(/^\d+/, "");
      if (reduceMotion) return;
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / 1200);
        const eased = 1 - Math.pow(1 - t, 3);
        counter.textContent = `${Math.round(target * eased)}${suffix}`;
        if (t < 1) window.requestAnimationFrame(step);
      };
      counter.textContent = `0${suffix}`;
      window.requestAnimationFrame(step);
    };

    const revealer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const item = entry.target as HTMLElement;
        item.dataset.visible = "true";
        revealer.unobserve(item);
        window.setTimeout(() => runCount(item), 250);
      });
    }, { threshold: 0.25 });
    items.forEach((item) => revealer.observe(item));

    const resizer = new ResizeObserver(() => {
      measure();
      schedule();
    });
    resizer.observe(list);

    measure();
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      revealer.disconnect();
      resizer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <section ref={sectionRef} className={styles.section} aria-labelledby="growth-title">
      <div className="page-container">
        <header className={styles.header}>
          <p className={styles.label}>Hành trình phát triển</p>
          <h2 id="growth-title" className={`${styles.title} ${serif.className}`}>
            <span className={styles.titleGold}>Từ Việt Nam,</span>
            <span className={styles.titleGreen}>vươn ra thế giới</span>
          </h2>
          <p className={styles.lead}>
            Mỗi cột mốc là một bước tiến, đánh dấu sự nỗ lực không ngừng của Asia F&amp;B trong hành trình mang hương vị Việt đến với thế giới.
          </p>
        </header>

        <div className={styles.timeline}>
          <div ref={trackRef} className={styles.track} aria-hidden="true">
            <div className={styles.fill} />
            <div className={styles.tip} />
          </div>

          <ol ref={listRef} className={styles.list}>
            {milestones.map((milestone, index) => {
              const Icon = milestone.icon;
              return (
                <li
                  key={milestone.date}
                  data-item
                  className={`${styles.item} ${index % 2 === 0 ? styles.left : styles.right}`}
                  style={{ "--row": index + 1 } as CSSProperties}
                >
                  <span data-dot className={styles.dot} aria-hidden="true" />
                  <article className={styles.card}>
                    <div className={styles.media}>
                      {milestone.image ? (
                        <Image src={milestone.image} alt="" fill sizes="(min-width: 992px) 480px, 90vw" className={styles.photo} />
                      ) : (
                        <div className={styles.placeholder} aria-hidden="true">
                          <Icon className={styles.ghost} strokeWidth={1} />
                          <span className={styles.iconRing}>
                            <Icon size={34} strokeWidth={1.75} />
                          </span>
                        </div>
                      )}
                      <span className={styles.step}>{String(index + 1).padStart(2, "0")}</span>
                      <p className={`${styles.year} ${serif.className}`} aria-hidden="true">{milestone.year}</p>
                    </div>
                    <div className={styles.body}>
                      <p className={styles.date}>{milestone.date}</p>
                      <h3 className={styles.heading}>{milestone.heading}</h3>
                      <p className={styles.text}>{renderText(milestone)}</p>
                      {milestone.tags && (
                        <div className={styles.tagGroups}>
                          {milestone.tags.map((group, groupIndex) => {
                            // Pop the tags in one run across groups.
                            const offset = milestone.tags!.slice(0, groupIndex).reduce((sum, previous) => sum + previous.items.length, 0);
                            return (
                            <Fragment key={group.label}>
                              <span className={styles.tagLabel}>{group.label}</span>
                              <ul className={styles.tags} aria-label={group.label}>
                                {group.items.map((tag, tagIndex) => (
                                  <li
                                    key={tag}
                                    className={`${styles.tag} ${group.filled ? styles.tagFilled : ""}`}
                                    style={{ transitionDelay: `${450 + (offset + tagIndex) * 60}ms` }}
                                  >
                                    {tag}
                                  </li>
                                ))}
                              </ul>
                            </Fragment>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </article>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
