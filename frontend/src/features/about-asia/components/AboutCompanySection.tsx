"use client";

import Image from "next/image";
import { Gem, Globe, Leaf, Play, Target, Trophy, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import styles from "./AboutCompanySection.module.css";

const VIDEO_ID = "WhKFjee7F5A";

const stats = [
  { icon: Users, value: "500+", label: "Nhân viên" },
  { icon: Trophy, value: "5+", label: "Thương hiệu sản phẩm" },
  { icon: Globe, value: "50+", label: "Quốc gia" },
  { icon: Leaf, value: "1", label: "Đội ngũ vững mạnh" },
];

export default function AboutCompanySection() {
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const videoRef = useRef<HTMLDivElement>(null);

  // Start the (muted) intro video shortly before it scrolls into view.
  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsVideoPlaying(true);
        observer.disconnect();
      }
    }, { rootMargin: "800px 0px", threshold: 0 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <section id="about-company" className={styles.section} aria-labelledby="about-company-title">
      <div className={styles.top}>
        <div className={`page-container ${styles.grid}`}>
          <div className={styles.text}>
            <p className={styles.label}>Về chúng tôi</p>
            <h2 id="about-company-title" className={styles.title}>
              <span className={styles.line}>ASIA FOOD &amp; BEVERAGE</span>
              <span className={`${styles.line} ${styles.titleAccent}`}>Mang hương vị Việt Nam</span>
              <span className={`${styles.line} ${styles.titleAccent}`}>đến thị trường thế giới</span>
            </h2>
            <p className={styles.body}>
              Asia F&amp;B chuyên phát triển và phân phối các sản phẩm đồ uống có nguồn gốc từ thiên nhiên cho thị
              trường trong nước &amp; quốc tế. Từ năm 2016, chúng tôi đã đồng hành cùng hơn 100 thương hiệu tại trên 50
              quốc gia, không ngừng nghiên cứu công thức, phát triển sản phẩm và tối ưu năng lực sản xuất.
            </p>
            <p className={styles.body}>
              Tại Việt Nam và quốc tế, Asia F&amp;B phát triển các thương hiệu tiêu biểu như Wana, Solavie, Wizer,
              M-Coffee... mang đến nhiều lựa chọn thức uống từ tự nhiên chất lượng: nước dừa, nước ép trái cây, nước
              nha đam, kombucha, trà và cà phê mang đậm bản sắc Việt.
            </p>
            <p className={styles.tagline}>Asia F&amp;B – From Vietnam, For the World.</p>
          </div>

          <div className={styles.product}>
            <Image
              src="/assets/images/about-sugarcane/about-wana-pineapple.webp"
              alt="Lon nước ép dứa Wana bên ly nước ép, miếng dứa và lá bạc hà trên bệ đá"
              width={1010}
              height={1184}
              sizes="(max-width: 767px) 72vw, (max-width: 1199px) 34vw, 26vw"
            />
          </div>

          <div className={styles.media}>
            <div ref={videoRef} className={styles.video}>
              {isVideoPlaying ? (
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${VIDEO_ID}?autoplay=1&mute=1&loop=1&playlist=${VIDEO_ID}&playsinline=1&rel=0`}
                  title="Giới thiệu Asia Food & Beverage co.ltd"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  allowFullScreen
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setIsVideoPlaying(true)}
                  aria-label="Phát video giới thiệu Asia Food & Beverage co.ltd"
                  className={styles.poster}
                  style={{ backgroundImage: `url('https://img.youtube.com/vi/${VIDEO_ID}/maxresdefault.jpg')` }}
                >
                  <span className={styles.play}>
                    <Play aria-hidden="true" />
                  </span>
                </button>
              )}
            </div>

            <ul className={styles.stats}>
              {stats.map(({ icon: Icon, value, label }) => (
                <li key={label}>
                  <Icon aria-hidden="true" className={styles.statIcon} />
                  <strong>{value}</strong>
                  <span>{label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <svg className={styles.wave} viewBox="0 0 1440 110" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 46C210 18 420 14 640 52s470 66 800-10V110H0Z" />
        </svg>
      </div>

      <div className={styles.bottom}>
        <div className={`page-container ${styles.cards}`}>
          <article className={`${styles.card} ${styles.mission}`}>
            <header className={styles.cardHead}>
              <span className={styles.cardIcon}>
                <Gem aria-hidden="true" />
              </span>
              <h3>Sứ mệnh</h3>
            </header>
            <p>
              Kiến tạo những sản phẩm nước giải khát chất lượng từ nguồn nguyên liệu đặc trưng của Việt Nam, kết hợp
              công nghệ, đổi mới sáng tạo và năng lực sản xuất để đáp ứng đa dạng nhu cầu của thị trường trong nước và
              quốc tế.
            </p>
          </article>

          <article className={`${styles.card} ${styles.vision}`}>
            <header className={styles.cardHead}>
              <span className={styles.cardIcon}>
                <Target aria-hidden="true" />
              </span>
              <h3>Tầm nhìn</h3>
            </header>
            <p>
              Trở thành doanh nghiệp nước giải khát Việt Nam được tin chọn trên thị trường toàn cầu, sở hữu những thương
              hiệu tiêu biểu có bản sắc riêng và đưa sản phẩm, nguyên liệu cùng hương vị Việt Nam đến với người tiêu dùng
              trên thế giới.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
