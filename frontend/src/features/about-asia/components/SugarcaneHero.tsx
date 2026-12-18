"use client";

import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { useEffect, useRef, type CSSProperties } from "react";
import styles from "./SugarcaneHero.module.css";

const asset = "/assets/images/about-sugarcane";

/*
 * Plays once each time the page is opened (coming back from another page plays it again), always,
 * with no skip: the clip (cane falls, bursts, swirls into the can) up to VIDEO_END, then the clip's
 * can glides onto the banner's can (MORPH_MS) and the copy slides in.
 * While the browser tab is hidden the clip waits, so nobody misses it.
 */
const VIDEO_END = 7.9; // seconds: the can stands clean
const INTRO_FADE = [1.2, 2.4] as const; // seconds of clip
const MORPH_MS = 1600;
const VIDEO_FADE_MS = [250, 1600] as const;
const TEXT_MS = [1200, 2600] as const;
const FINISH_MS = 2700;

/*
 * The clip plays in its own <video> element (decoded and scaled by the GPU: smoothest). Only the
 * Gemini mark at (90.6%, 83.3%) of the frame is covered, by a small canvas laid over it that copies,
 * frame by frame, a patch at the same distance from the bright centre, feathered at the edge.
 * Coordinates are in 1280×720 units and scaled to the real video size.
 */
const MARK = { x: 1160, y: 600, r: 48, sourceDx: 42, sourceDy: -91, width: 1280, height: 720 };

/* The bar above the page takes the hero's colour while the hero is under it (Navbar.module.css). */
const NAVBAR_HEIGHT = 89;
type NavTone = "video" | "banner" | null;

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number, [start, end]: readonly [number, number]) => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};

const markStyle: CSSProperties = {
  left: `${((MARK.x - MARK.r) / MARK.width) * 100}%`,
  top: `${((MARK.y - MARK.r) / MARK.height) * 100}%`,
  width: `${((MARK.r * 2) / MARK.width) * 100}%`,
  height: `${((MARK.r * 2) / MARK.height) * 100}%`,
};

export default function SugarcaneHero() {
  const sceneRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const markRef = useRef<HTMLCanvasElement>(null);
  const copyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const scene = sceneRef.current;
    const video = videoRef.current;
    const mark = markRef.current;
    const copy = copyRef.current;
    const markContext = mark?.getContext("2d");
    if (!scene || !video || !mark || !copy || !markContext) return;

    const root = document.documentElement;
    let videoFrame = 0;
    let animationFrame = 0;
    let finishing = false;
    let disposed = false;
    let morph = 0;

    const updateNavTone = () => {
      const underBar = scene.getBoundingClientRect().bottom > NAVBAR_HEIGHT + 40;
      const tone: NavTone = !underBar ? null : morph >= 0.5 ? "banner" : "video";
      if (tone) root.dataset.navTone = tone;
      else delete root.dataset.navTone;
    };

    const set = (values: { morph: number; video: number; text: number; intro: number }) => {
      scene.style.setProperty("--morph", `${values.morph}`);
      scene.style.setProperty("--video-opacity", `${values.video}`);
      scene.style.setProperty("--text", `${values.text}`);
      scene.style.setProperty("--intro", `${values.intro}`);
      // Invisible calls to action must not receive keyboard focus.
      copy.inert = values.text < 0.6;
      const crossed = (values.morph >= 0.5) !== (morph >= 0.5);
      morph = values.morph;
      if (crossed) updateNavTone();
    };

    const paintMark = () => {
      if (video.readyState < 2 || !video.videoWidth) return;
      const scaleX = video.videoWidth / MARK.width;
      const scaleY = video.videoHeight / MARK.height;
      const size = Math.round(MARK.r * 2 * scaleX);
      if (mark.width !== size) { mark.width = size; mark.height = size; }
      const r = size / 2;
      markContext.globalCompositeOperation = "source-over";
      markContext.clearRect(0, 0, size, size);
      markContext.drawImage(
        video,
        (MARK.x - MARK.r + MARK.sourceDx) * scaleX, (MARK.y - MARK.r + MARK.sourceDy) * scaleY, size, size,
        0, 0, size, size,
      );
      const fade = markContext.createRadialGradient(r, r, r * 0.54, r, r, r * 0.96);
      fade.addColorStop(0, "#000");
      fade.addColorStop(1, "#0000");
      markContext.globalCompositeOperation = "destination-in";
      markContext.fillStyle = fade;
      markContext.fillRect(0, 0, size, size);
    };

    const end = () => Math.min(VIDEO_END, (video.duration || VIDEO_END) - 0.05);

    const finish = () => {
      if (finishing || disposed) return;
      finishing = true;
      video.pause();
      paintMark();
      const start = performance.now();
      const step = (now: number) => {
        const elapsed = now - start;
        set({
          morph: smooth(elapsed, [0, MORPH_MS]),
          video: 1 - smooth(elapsed, VIDEO_FADE_MS),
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
      paintMark();
      const time = video.currentTime;
      set({ morph: 0, video: 1, text: 0, intro: 1 - smooth(time, INTRO_FADE) });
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
      set({ morph: 1, video: 0, text: 1, intro: 0 });
      scene.dataset.phase = "done";
    };
    const resume = () => { if (!finishing && !disposed) video.play().catch(() => { if (!disposed) showEnd(); }); };
    const onVisibility = () => {
      if (finishing) return;
      if (document.visibilityState === "hidden") video.pause();
      else resume();
    };

    const onTimeUpdate = () => { if (!finishing && video.currentTime >= end()) finish(); };
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("ended", finish);
    video.addEventListener("error", showEnd);
    video.addEventListener("loadeddata", paintMark);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("scroll", updateNavTone, { passive: true });
    window.addEventListener("resize", updateNavTone);

    scene.dataset.phase = "playing";
    set({ morph: 0, video: 1, text: 0, intro: 1 });
    watch();
    if (document.visibilityState === "visible") resume();
    updateNavTone();

    return () => {
      disposed = true;
      if (videoFrame && "cancelVideoFrameCallback" in video) video.cancelVideoFrameCallback(videoFrame);
      cancelAnimationFrame(animationFrame);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("ended", finish);
      video.removeEventListener("error", showEnd);
      video.removeEventListener("loadeddata", paintMark);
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
        {/* One 16:9 box holds both pictures, so the can in each can be lined up in box percentages. */}
        <div className={styles.media} aria-hidden="true">
          <div className={styles.banner}>
            <Image
              src={`${asset}/wana-sugarcane-hero-banner.webp`}
              alt=""
              fill
              loading="eager"
              sizes="(max-width: 479px) 130vw, (max-aspect-ratio: 4 / 5) 130vw, 100vw"
            />
          </div>
          <div className={styles.video}>
            <video
              ref={videoRef}
              poster={`${asset}/wana-sugarcane-poster.webp`}
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              tabIndex={-1}
            >
              {/* Phones and tablets: 1080p, 3 MB instead of 11 MB. */}
              <source src={`${asset}/wana-sugarcane-intro-1080.mp4`} type="video/mp4" media="(max-width: 1024px)" />
              <source src={`${asset}/wana-sugarcane-intro.mp4`} type="video/mp4" />
            </video>
            <canvas ref={markRef} className={styles.mark} style={markStyle} />
          </div>
        </div>

        <p className={styles.intro}>
          <span>ASIA FOOD &amp; BEVERAGE · SUGAR CANE JUICE</span>
          Từ cây mía Việt Nam<br />đến từng lon nước mát lành.
        </p>

        <div ref={copyRef} className={styles.copy}>
          <p className={styles.eyebrow} style={{ "--delay": 0 } as CSSProperties}>
            ASIA FOOD &amp; BEVERAGE
          </p>
          <h1 className={styles.headline}>
            <span style={{ "--delay": 0.12 } as CSSProperties}>PURE</span>
            <span style={{ "--delay": 0.22 } as CSSProperties}>SUGAR CANE</span>
          </h1>
          <p className={styles.lead} style={{ "--delay": 0.36 } as CSSProperties}>
            Hương mía tự nhiên. Sảng khoái trong từng ngụm.
          </p>
          <a href="#wana-products" className={styles.cta} style={{ "--delay": 0.48 } as CSSProperties}>
            KHÁM PHÁ SẢN PHẨM <span aria-hidden="true" className={styles.ctaRule} /> <ArrowRight size={18} />
          </a>
        </div>
      </div>
    </section>
  );
}
