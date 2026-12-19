"use client";

import Image from "next/image";
import { Bricolage_Grotesque } from "next/font/google";
import { ArrowRight } from "lucide-react";
import { useEffect, useRef, type CSSProperties } from "react";
import styles from "./SugarcaneHero.module.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], weight: "800", display: "swap" });
const asset = "/assets/images/about-sugarcane";

/*
 * Plays once each time the page is opened (coming back from another page plays it again), always,
 * with no skip: the clip (a sheet of paper folds itself into a cane field, ribbons of light wind into
 * the can) up to VIDEO_END. Then the page's own sharp can takes the place of the clip's (CAN_MS) and
 * grows to its final size, while the hills of the banner rise in front of the clip's field like the
 * next page of a pop-up book (RISE_MS); the can hops, and the words rise.
 * While the browser tab is hidden the clip waits, so nobody misses it.
 */
const VIDEO_END = 8.5; // seconds: the can stands clean
const INTRO_FADE = [1.2, 2.4] as const; // seconds of clip
const CAN_MS = [0, 260] as const;
const RISE_MS = [160, 1260] as const;
const SKY_MS = [160, 760] as const;
const GROW_MS = [200, 1260] as const;
const HOP_MS = [700, 1300] as const;
const LAND_MS = [1300, 1600] as const;
const TEXT_MS = [1000, 2450] as const;
const FINISH_MS = 2550;

/* Where the can stands in the last frame of the clip, as fractions of the frame. */
const CLIP_CAN = { x: 0.5015, foot: 0.891, height: 0.608 };

/* The bar above the page takes the hero's colour while the hero is under it (Navbar.module.css). */
const NAVBAR_HEIGHT = 89;
type NavTone = "video" | "banner" | null; // the clip's paper, then the banner's sky

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number, [start, end]: readonly [number, number]) => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};

const easeOut = (value: number, [start, end]: readonly [number, number]) => 1 - (1 - clamp((value - start) / (end - start))) ** 3;
/** 0 → 1 → 0 over the interval. */
const arc = (value: number, [start, end]: readonly [number, number]) => Math.sin(clamp((value - start) / (end - start)) * Math.PI);

const END_STATE = { rise: 1, sky: 1, can: 1, grow: 1, hop: 0, land: 0, text: 1, intro: 0 };
type SceneState = typeof END_STATE;
const START_STATE: SceneState = { ...END_STATE, rise: 0, sky: 0, can: 0, grow: 0, text: 0 };

export default function SugarcaneHero() {
  const sceneRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canRef = useRef<HTMLImageElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scene = sceneRef.current;
    const video = videoRef.current;
    const can = canRef.current;
    const copy = copyRef.current;
    if (!scene || !video || !can || !copy) return;

    const root = document.documentElement;
    let videoFrame = 0;
    let animationFrame = 0;
    let finishing = false;
    let disposed = false;
    let sky = 0;

    const updateNavTone = () => {
      const underBar = scene.getBoundingClientRect().bottom > NAVBAR_HEIGHT + 40;
      const tone: NavTone = !underBar ? null : sky >= 0.5 ? "banner" : "video";
      if (tone) root.dataset.navTone = tone;
      else delete root.dataset.navTone;
    };

    const set = (values: SceneState) => {
      for (const [name, value] of Object.entries(values)) scene.style.setProperty(name === "sky" ? "--sky-in" : `--${name}`, `${value}`);
      // Invisible calls to action must not receive keyboard focus.
      copy.inert = values.text < 0.6;
      const crossed = (values.sky >= 0.5) !== (sky >= 0.5);
      sky = values.sky;
      if (crossed) updateNavTone();
    };

    // Measured, because the clip is scaled differently from the banner on wide screens.
    const placeCanOnClip = () => {
      const frame = video.getBoundingClientRect();
      const box = can.offsetParent?.getBoundingClientRect();
      if (!box || !can.offsetHeight) return;
      scene.style.setProperty("--from-scale", `${(frame.height * CLIP_CAN.height) / can.offsetHeight}`);
      scene.style.setProperty("--from-x", `${frame.left + frame.width * CLIP_CAN.x - (box.left + can.offsetLeft)}px`);
      scene.style.setProperty("--from-y", `${frame.top + frame.height * CLIP_CAN.foot - (box.top + can.offsetTop + can.offsetHeight)}px`);
    };

    const end = () => Math.min(VIDEO_END, (video.duration || VIDEO_END) - 0.05);

    const finish = () => {
      if (finishing || disposed) return;
      finishing = true;
      video.pause();
      placeCanOnClip();
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const start = performance.now();
      const step = (now: number) => {
        const elapsed = now - start;
        set({
          rise: easeOut(elapsed, RISE_MS),
          sky: smooth(elapsed, SKY_MS),
          can: smooth(elapsed, CAN_MS),
          grow: smooth(elapsed, GROW_MS),
          hop: still ? 0 : arc(elapsed, HOP_MS),
          land: still ? 0 : arc(elapsed, LAND_MS),
          text: clamp((elapsed - TEXT_MS[0]) / (TEXT_MS[1] - TEXT_MS[0])),
          intro: 0,
        });
        if (elapsed < FINISH_MS) animationFrame = requestAnimationFrame(step);
        else scene.dataset.phase = "done";
      };
      animationFrame = requestAnimationFrame(step);
    };

    const onFrame = () => {
      if (disposed || finishing) return;
      const time = video.currentTime;
      set({ ...START_STATE, intro: 1 - smooth(time, INTRO_FADE) });
      if (time >= end()) finish();
      else watch();
    };
    // Every presented video frame where supported, otherwise every display frame.
    function watch() {
      if ("requestVideoFrameCallback" in video!) videoFrame = video!.requestVideoFrameCallback(onFrame);
      else animationFrame = requestAnimationFrame(onFrame);
    }

    // Autoplay can still be refused (e.g. battery saver): show the banner rather than a still clip.
    const showEnd = () => {
      finishing = true;
      set(END_STATE);
      scene.dataset.phase = "done";
    };
    const resume = () => { if (!finishing && !disposed) video.play().catch(() => { if (!disposed) showEnd(); }); };
    const onVisibility = () => {
      if (finishing) return;
      if (document.visibilityState === "hidden") video.pause();
      else resume();
    };

    // With a mouse the can, the words and the field shift a few pixels apart, like looking into a paper model.
    const parallax = window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    let lean = 0;
    let leanTarget = 0;
    let leanFrame = 0;
    const leanStep = () => {
      lean += (leanTarget - lean) * 0.08;
      const settled = Math.abs(leanTarget - lean) < 0.002;
      if (settled) lean = leanTarget;
      scene.style.setProperty("--lean", lean.toFixed(4));
      leanFrame = settled ? 0 : requestAnimationFrame(leanStep);
    };
    const leanTo = (value: number) => {
      leanTarget = value;
      if (!leanFrame) leanFrame = requestAnimationFrame(leanStep);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (parallax.matches && scene.dataset.phase === "done") leanTo((event.clientX / window.innerWidth) * 2 - 1);
    };
    const onPointerLeave = () => { if (lean || leanTarget) leanTo(0); };
    scene.addEventListener("pointermove", onPointerMove);
    scene.addEventListener("pointerleave", onPointerLeave);

    const onTimeUpdate = () => { if (!finishing && video.currentTime >= end()) finish(); };
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("ended", finish);
    video.addEventListener("error", showEnd);
    window.addEventListener("resize", placeCanOnClip);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("scroll", updateNavTone, { passive: true });
    window.addEventListener("resize", updateNavTone);

    scene.dataset.phase = "playing";
    set({ ...START_STATE, intro: 1 });
    watch();
    if (document.visibilityState === "visible") resume();
    updateNavTone();

    return () => {
      disposed = true;
      if (videoFrame && "cancelVideoFrameCallback" in video) video.cancelVideoFrameCallback(videoFrame);
      cancelAnimationFrame(animationFrame);
      cancelAnimationFrame(leanFrame);
      scene.removeEventListener("pointermove", onPointerMove);
      scene.removeEventListener("pointerleave", onPointerLeave);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("ended", finish);
      video.removeEventListener("error", showEnd);
      window.removeEventListener("resize", placeCanOnClip);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("scroll", updateNavTone);
      window.removeEventListener("resize", updateNavTone);
      video.pause();
      delete root.dataset.navTone;
    };
  }, []);

  return (
    <section ref={sceneRef} className={styles.scene} aria-label="Giới thiệu nước mía Wana">
      <div className={styles.stage}>
        {/* Clip, field and can each sit in the same 16:9 box, so positions line up in box percentages. */}
        <div className={styles.clip} aria-hidden="true">
          <div className={styles.box}>
            <video
              ref={videoRef}
              poster={`${asset}/wana-paper-poster.webp`}
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              tabIndex={-1}
            >
              {/* The site's breakpoints: phones below md (768px) 720p, 2 MB; from xl (1200px) on sharp or very
                  wide screens 1440p, 5.5 MB; everything between 1080p, 4 MB. */}
              <source src={`${asset}/wana-paper-film-hd-720.mp4`} type="video/mp4" media="(max-width: 767.98px)" />
              <source
                src={`${asset}/wana-paper-film-hd-1440.mp4`}
                type="video/mp4"
                media="(min-width: 1200px) and (min-resolution: 1.25dppx), (min-width: 1921px)"
              />
              <source src={`${asset}/wana-paper-film-hd-1080.mp4`} type="video/mp4" />
            </video>
          </div>
        </div>

        <div className={styles.paper} aria-hidden="true">
          <div className={styles.box}>
            <Image
              src={`${asset}/wana-sugarcane-paper-field.webp`}
              alt=""
              width={3360}
              height={1350}
              loading="eager"
              sizes="250vh"
              className={styles.field}
            />
          </div>
        </div>
        {/* The same picture without sky and sun (CSS mask): this layer rises from below. */}
        <div className={styles.hills} aria-hidden="true">
          <div className={styles.box}>
            <Image
              src={`${asset}/wana-sugarcane-paper-field.webp`}
              alt=""
              width={3360}
              height={1350}
              loading="eager"
              sizes="250vh"
              className={`${styles.field} ${styles.cutout}`}
            />
          </div>
        </div>

        <h1 className={`${styles.title} ${display.className}`}>
          <span className={styles.pure}><span>PURE</span></span>{" "}
          <span className={styles.sugar}><span style={{ "--delay": 0.1 } as CSSProperties}>SUGAR</span></span>{" "}
          <span className={styles.cane}><span style={{ "--delay": 0.2 } as CSSProperties}>CANE</span></span>
        </h1>

        <div className={styles.canLayer} aria-hidden="true">
          <div className={styles.box}>
            <span className={styles.shadow} />
            <Image
              ref={canRef}
              src={`${asset}/wana-sugarcane-paper-can.webp`}
              alt=""
              width={503}
              height={1280}
              loading="eager"
              sizes="28vh"
              className={styles.can}
            />
          </div>
        </div>

        <p className={styles.intro}>
          <span>ASIA FOOD &amp; BEVERAGE · SUGAR CANE JUICE</span>
          Từ cây mía Việt Nam<br />đến từng lon nước mát lành.
        </p>

        <div ref={copyRef} className={styles.copy}>
          <p className={styles.eyebrow} style={{ "--delay": 0.26 } as CSSProperties}>
            ASIA FOOD &amp; BEVERAGE
          </p>
          <p className={styles.lead} style={{ "--delay": 0.36 } as CSSProperties}>
            <span>Hương mía tự nhiên.</span> <span>Sảng khoái trong từng ngụm.</span>
          </p>
          <a href="#wana-products" className={styles.cta} style={{ "--delay": 0.48 } as CSSProperties}>
            KHÁM PHÁ SẢN PHẨM <span aria-hidden="true" className={styles.ctaRule} /> <ArrowRight size={18} />
          </a>
        </div>
      </div>
    </section>
  );
}
