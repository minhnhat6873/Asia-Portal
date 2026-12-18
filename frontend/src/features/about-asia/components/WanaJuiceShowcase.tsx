"use client";

import Image from "next/image";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import styles from "./WanaJuiceShowcase.module.css";

const asset = "/assets/images/about-sugarcane";

type Product = {
  key: string;
  /** Short flavour name shown in the column and product details. */
  name: string;
  full: string;
  kicker: string;
  desc: string;
  color: string;
  /** Text colour on the product colour (dark on the yellow ones). */
  ink: string;
  size: [number, number];
};

/** Printed on every can of the Wana "Juice Drink" line. */
const VOLUME = "330ml (11.15 fl oz)";

// The Wana "Juice Drink" can line on asiafnb.com (Fruit Juice Drinks), text in Vietnamese.
const products: Product[] = [
  {
    key: "guava",
    name: "Ổi",
    full: "Nước ép ổi Wana",
    kicker: "Nước ép",
    desc: "Vị ổi chín ngọt tự nhiên và thanh mát, kết cấu mượt mà cùng hương trái cây nhiệt đới đậm đà. Ngon nhất khi uống lạnh.",
    color: "#e8566a",
    ink: "#ffffff",
    size: [674, 1186],
  },
  {
    key: "orange",
    name: "Cam",
    full: "Nước ép cam Wana",
    kicker: "Nước ép",
    desc: "Vị cam chín ngọt dịu xen chút chua thanh, tươi mát và dễ uống, phù hợp với mọi lứa tuổi.",
    color: "#ee7a12",
    ink: "#ffffff",
    size: [675, 1186],
  },
  {
    key: "mango",
    name: "Xoài",
    full: "Nước ép xoài Wana",
    kicker: "Nước ép",
    desc: "Hương vị đậm đà của xoài chín nhiệt đới, ngọt tự nhiên và mọng nước, mượt mà cho mỗi ngày.",
    color: "#f3ad19",
    ink: "#3a2500",
    size: [675, 1186],
  },
  {
    key: "tamarind",
    name: "Me",
    full: "Nước ép me Wana",
    kicker: "Nước ép",
    desc: "Vị chua ngọt đặc trưng của me chọn lọc, êm dịu và cân bằng, mang đến trải nghiệm nhiệt đới độc đáo. Ngon nhất khi uống lạnh.",
    color: "#8f1d22",
    ink: "#ffffff",
    size: [675, 1186],
  },
  {
    key: "pineapple",
    name: "Dứa",
    full: "Nước ép dứa Wana",
    kicker: "Nước ép",
    desc: "Hương dứa chín thơm lừng, ngọt tự nhiên xen chút chua nhẹ, tươi mát suốt cả ngày. Ngon nhất khi uống lạnh.",
    color: "#f1cd1f",
    ink: "#3a2f00",
    size: [674, 1186],
  },
];

// Same for every can (product specifications on asiafnb.com).
const facts = ["Lon nhôm", "Hạn dùng 24 tháng", "Xuất xứ Việt Nam"];

const vars = (product: Product, index?: number) =>
  ({
    "--c": product.color,
    "--ink": product.ink,
    "--can-ratio": product.size[0] / product.size[1],
    ...(index === undefined ? {} : { "--i": index }),
  }) as CSSProperties;

export default function WanaJuiceShowcase() {
  const [open, setOpen] = useState<number | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const hitRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const lastOpen = useRef<number | null>(null);
  const closeTimers = useRef<number[]>([]);

  const cancelClose = useCallback(() => {
    closeTimers.current.forEach(window.clearTimeout);
    closeTimers.current = [];
    if (stageRef.current) delete stageRef.current.dataset.closing;
  }, []);

  const showProduct = (index: number) => {
    cancelClose();
    setOpen(index);
  };

  const closeProduct = useCallback(() => {
    const stage = stageRef.current;
    if (!stage || closeTimers.current.length) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setOpen(null);
      return;
    }
    // Fade details before removing them from layout; restore column labels once it settles.
    stage.dataset.closing = "true";
    closeTimers.current = [
      window.setTimeout(() => setOpen(null), 160),
      window.setTimeout(() => { delete stage.dataset.closing; closeTimers.current = []; }, 620),
    ];
  }, []);

  // Columns rise in once when the section comes into view.
  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    if (!section || !stage) return;
    // Measure the stable stage, not the columns that change size during a transition.
    const measure = () => {
      stage.style.setProperty("--stage-width", `${stage.clientWidth}px`);
      stage.style.setProperty("--stage-height", `${stage.clientHeight}px`);
    };
    measure();
    const resizer = new ResizeObserver(measure);
    resizer.observe(stage);
    section.dataset.ready = "true";
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      section.dataset.shown = "true";
      products.forEach((product) => {
        const image = new window.Image();
        image.src = `${asset}/wana-can-${product.key}.webp`;
        void image.decode().catch(() => {});
      });
      observer.disconnect();
    }, { threshold: 0.2 });
    observer.observe(section);
    return () => { observer.disconnect(); resizer.disconnect(); cancelClose(); };
  }, [cancelClose]);

  // Move focus with the view: into the open product, back to its column on close.
  useEffect(() => {
    if (open !== null) {
      // Opening a lower row must not leave the back button above the viewport.
      if (lastOpen.current === null && stageRef.current) {
        const stage = stageRef.current;
        if (stage.getBoundingClientRect().top < 89 || stage.getBoundingClientRect().top > window.innerHeight - 80) {
          stage.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        }
      }
      lastOpen.current = open;
      backRef.current?.focus({ preventScroll: true });
      const onKey = (event: KeyboardEvent) => {
        if (event.key === "Escape") closeProduct();
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }
    if (lastOpen.current !== null) {
      hitRefs.current[lastOpen.current]?.focus({ preventScroll: true });
      lastOpen.current = null;
    }
  }, [open, closeProduct]);

  const active = open === null ? null : products[open];

  return (
    <section
      ref={sectionRef}
      id="wana-products"
      className={styles.section}
      aria-labelledby="wana-products-title"
      data-open={open === null ? undefined : "true"}
      style={active ? vars(active) : undefined}
    >
      <div className="page-container">
        <header className={styles.header}>
          <p className={styles.label}>Sản phẩm của chúng tôi</p>
          <h2 id="wana-products-title" className={styles.title}>Nước ép trái cây <span className="whitespace-nowrap">Asia F&amp;B</span></h2>
          <p className={styles.lead}>
            Năm hương vị nhiệt đới đóng lon nhôm 330ml, sản xuất tại Việt Nam và xuất khẩu ra thị trường quốc tế.
          </p>
        </header>

        <div ref={stageRef} className={styles.stage} data-open={open === null ? undefined : "true"} style={{ "--count": products.length, ...(active ? vars(active) : {}) } as CSSProperties}>
          {products.map((product, index) => {
            const isOpen = open === index;
            return (
              <div
                key={product.key}
                className={styles.col}
                data-open={isOpen ? "true" : undefined}
                inert={open !== null && !isOpen}
                style={vars(product, index)}
              >
                <span className={styles.can}>
                  <Image
                    src={`${asset}/wana-can-${product.key}.webp`}
                    alt={`Lon ${product.full} 330ml`}
                    width={product.size[0]}
                    height={product.size[1]}
                    sizes="(min-width: 768px) 380px, 220px"
                  />
                </span>

                <div className={styles.info}>
                  <p className={styles.kicker}>{product.kicker}</p>
                  <h3 className={styles.name}>{product.name}</h3>
                  <p className={styles.sub}>{VOLUME}</p>
                  <span className={styles.more} aria-hidden="true">
                    Xem thêm <ArrowRight size={13} />
                  </span>

                  <div id={`wana-details-${product.key}`} className={styles.details}>
                    <div className={styles.detailsInner}>
                      <ul className={styles.facts}>
                        {facts.map((fact) => <li key={fact}>{fact}</li>)}
                      </ul>
                      <p className={styles.desc}>{product.desc}</p>
                      <div className={styles.actions}>
                        <a href="https://asiafnb.com/contact-us/" target="_blank" rel="noopener noreferrer" className={styles.primary}>
                          Liên hệ hợp tác <ArrowRight size={15} />
                        </a>
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  ref={(element) => { hitRefs.current[index] = element; }}
                  type="button"
                  className={styles.hit}
                  aria-expanded={isOpen}
                  aria-controls={`wana-details-${product.key}`}
                  aria-label={`Xem thêm: ${product.full}`}
                  onClick={() => showProduct(index)}
                />
              </div>
            );
          })}

          <button ref={backRef} type="button" className={styles.back} aria-label="Tất cả hương vị" onClick={closeProduct} inert={open === null}>
            <ArrowLeft size={15} aria-hidden="true" /><span className={styles.backText}>Tất cả hương vị</span>
          </button>

          <div className={styles.thumbs} inert={open === null}>
            {products.map((product, index) => (
              <button
                key={product.key}
                type="button"
                className={styles.thumb}
                aria-label={`Xem ${product.full}`}
                aria-pressed={open === index}
                onClick={() => showProduct(index)}
              >
                <Image src={`${asset}/wana-can-${product.key}.webp`} alt="" width={product.size[0]} height={product.size[1]} sizes="40px" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
