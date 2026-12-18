"use client";

import Image from "next/image";
import { Lora } from "next/font/google";
import { ArrowRight, Leaf } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./FreshPressShowcase.module.css";

const asset = "/assets/images/about-sugarcane";
const serif = Lora({ subsets: ["latin", "vietnamese"], weight: "700", display: "swap" });

// Each product has its own hand + can layer and menu thumbnail. A hand layer
// is cut from the same scene as fresh-press-table.webp (2720x1530): it is
// anchored top-left and is 950x1304. New cans are wrapped onto the held can of
// fresh-press-hand-sugarcane.webp so the hand, pose and lighting stay the same.
const products = [
  {
    name: "Nước mía Wana",
    desc: "Nước mía tươi nguyên chất, ngọt thanh tự nhiên",
    volume: "330ml",
    image: "sugarcane",
    url: "https://asiafnb.com/product/premium-fruit-juice-with-pulp-330ml-sleek-can/",
  },
  {
    name: "Nước ép vải Wana",
    desc: "Hương vị vải thơm ngọt dịu, giàu vitamin",
    volume: "330ml",
    image: "lychee",
    url: "https://asiafnb.com/product/premium-fruit-juice-with-pulp-330ml-sleek-can/",
  },
  {
    name: "Sea Moss Chanh vàng & Gừng",
    desc: "Rêu biển thanh mát hòa quyện chanh vàng & gừng ấm nồng",
    volume: "320ml",
    image: "sea-moss-lemon-ginger",
    url: "https://asiafnb.com/product/sea-moss-lemon-ginger-320ml-aluminum-can/",
  },
  {
    name: "Sea Moss Chanh & Dứa",
    desc: "Hương vị rêu biển tươi mới cùng dứa ngọt, chanh thanh",
    volume: "320ml",
    image: "sea-moss-lime-pineapple",
    url: "https://asiafnb.com/product/sea-moss-lime-pineapple-320ml-aluminum-can/",
  },
  {
    name: "Sea Moss Dâu & Lê",
    desc: "Rêu biển dịu nhẹ cùng dâu tây chua ngọt & lê thanh mát",
    volume: "320ml",
    image: "sea-moss-strawberry-pear",
    url: "https://asiafnb.com/product/sea-moss-strawberry-pear-320ml-aluminum-can/",
  },
].map((product) => ({
  ...product,
  hand: `${asset}/fresh-press-hand-${product.image}.webp`,
  thumb: `${asset}/fresh-press-thumb-${product.image}.webp`,
}));

const AUTO_MS = 5000;
const OUT_MS = 430;
const GAP_MS = 140;
const IN_MS = 760;
const AWAY = "translate3d(-105%, -100%, 0) rotate(-14deg)";
const REST = "translate3d(0, 0, 0) rotate(0deg)";

const number = (index: number) => String(index + 1).padStart(2, "0");

export default function FreshPressShowcase() {
  const [selected, setSelected] = useState(0);
  const [shown, setShown] = useState(0);

  const sectionRef = useRef<HTMLElement>(null);
  const handRef = useRef<HTMLDivElement>(null);
  const target = useRef(0);
  const current = useRef(0);
  const busy = useRef(false);
  const alive = useRef(true);
  const lastChange = useRef(0);
  const paused = useRef(false);

  // Hand lifts the current can out to the top-left, the board stays empty for
  // a beat, then the hand brings the next can in and settles it.
  const play = useCallback(async () => {
    const hand = handRef.current;
    if (busy.current || !hand) return;
    busy.current = true;
    try {
      while (alive.current && target.current !== current.current) {
        const out = hand.animate([{ transform: REST }, { transform: AWAY }], {
          duration: OUT_MS,
          easing: "cubic-bezier(0.55, 0, 0.8, 0.3)",
          fill: "forwards",
        });
        await out.finished;
        if (!alive.current) return;
        current.current = target.current;
        setShown(target.current);
        await new Promise((resolve) => window.setTimeout(resolve, GAP_MS));
        const enter = hand.animate(
          [
            { transform: AWAY },
            { transform: "translate3d(1.6%, 1.2%, 0) rotate(1.5deg)", offset: 0.72 },
            { transform: REST },
          ],
          { duration: IN_MS, easing: "cubic-bezier(0.22, 0.8, 0.3, 1)", fill: "forwards" },
        );
        out.cancel();
        await enter.finished;
        enter.cancel();
      }
    } finally {
      busy.current = false;
    }
  }, []);

  const select = useCallback(
    (index: number) => {
      lastChange.current = performance.now();
      setSelected(index);
      target.current = index;
      void play();
    },
    [play],
  );

  useEffect(() => {
    alive.current = true;
    products.forEach(({ hand }) => {
      const image = new window.Image();
      image.src = hand;
    });

    let inView = false;
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      if (inView) lastChange.current = performance.now();
    }, { threshold: 0.35 });
    if (sectionRef.current) observer.observe(sectionRef.current);

    const timer = window.setInterval(() => {
      if (!inView || paused.current || busy.current || document.hidden) return;
      if (performance.now() - lastChange.current < AUTO_MS) return;
      select((target.current + 1) % products.length);
    }, 250);

    return () => {
      alive.current = false;
      observer.disconnect();
      window.clearInterval(timer);
    };
  }, [select]);

  const active = products[shown];

  return (
    <section ref={sectionRef} className={styles.section} aria-labelledby="fresh-press-title">
      <div className={styles.frame}>
        <div className={styles.scene}>
          <Image
            src={`${asset}/fresh-press-table.webp`}
            alt=""
            fill
            sizes="(max-width: 1023px) 134vw, 100vw"
            className={styles.table}
          />
          <div ref={handRef} className={styles.hand}>
            <Image src={active.hand} alt={`Tay cầm lon ${active.name}`} fill sizes="(max-width: 1023px) 47vw, 35vw" />
          </div>
        </div>
        <div className={styles.captionBar}>
          <div className="page-container">
            <p key={shown} className={styles.caption}>
              <span>{number(shown)}</span> • {active.name}
            </p>
          </div>
        </div>
      </div>

      <div className={styles.content}>
        <div className={`page-container ${styles.inner}`}>
          <div
            className={styles.card}
            onPointerEnter={() => { paused.current = true; }}
            onPointerLeave={(event) => { paused.current = event.currentTarget.contains(document.activeElement); lastChange.current = performance.now(); }}
            onFocus={() => { paused.current = true; }}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) paused.current = event.currentTarget.matches(":hover");
            }}
          >
            <p className={styles.badge}>
              <Leaf size={13} strokeWidth={2.4} aria-hidden="true" />
              Hương vị tự nhiên
            </p>
            <h2 id="fresh-press-title" className={`${serif.className} ${styles.title}`}>
              <span className={styles.titleAccent}>Mỗi lon, một</span>
              <br />
              vị ngon riêng.
            </h2>
            <p className={styles.lead}>
              Khám phá bộ sưu tập nước giải khát thảo mộc &amp; rêu biển thiên nhiên Wana
            </p>

            <ul className={styles.list}>
              {products.map((product, index) => (
                <li key={product.image}>
                  <button
                    type="button"
                    className={styles.item}
                    aria-pressed={selected === index}
                    onClick={() => select(index)}
                  >
                    <span className={styles.thumb}>
                      <Image src={product.thumb} alt="" fill sizes="48px" />
                    </span>
                    <span className={styles.name}>
                      <span className={styles.number}>{number(index)} •</span> {product.name}
                    </span>
                    <span className={styles.volume}>
                      {selected === index && (
                        <>
                          <span className={styles.dot} aria-hidden="true" />
                          <span className={styles.viewing}>Đang xem •</span>
                        </>
                      )}
                      {product.volume}
                    </span>
                    <span className={styles.desc}>{product.desc}</span>
                  </button>
                </li>
              ))}
            </ul>

            <a href={products[selected].url} target="_blank" rel="noopener noreferrer" className={styles.cta} aria-label={`Xem chi tiết ${products[selected].name}`}>
              Xem chi tiết sản phẩm <ArrowRight size={16} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
