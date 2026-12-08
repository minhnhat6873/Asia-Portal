import Image from "next/image";
import Link from "next/link";
import { Inter } from "next/font/google";
import { footerConfig } from "@/config/footer";

const footerFont = Inter({ subsets: ["latin", "vietnamese"], display: "swap" });
const HEADING = "mb-3 text-[18px] font-bold uppercase leading-tight text-footer-green";
const LINK = "break-words text-footer-ink no-underline transition-colors hover:text-footer-green hover:underline focus-visible:text-footer-green focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-footer-green";
const EXTERNAL = { target: "_blank", rel: "noopener noreferrer" };

export default function Footer() {
  const socialLinks = footerConfig.social.filter(({ href }) => href);
  return (
    <footer className={`${footerFont.className} border-0 bg-white text-[16px] font-normal leading-[1.6] text-footer-ink`}>
      <div className="page-container min-[1280px]:max-w-[1464px]">
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 py-10 md:gap-x-8 md:py-14 min-[1280px]:grid-cols-[minmax(0,1.4fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,0.8fr)] min-[1280px]:gap-x-10 min-[1280px]:py-16">
          <div className="col-span-2 min-w-0 [container-type:inline-size] min-[1280px]:col-span-1">
            <Image src={footerConfig.logo} alt="Asia F&B" width={112} height={112} className="mb-4 size-28 object-contain" />
            <p className="mb-3 text-[17px] font-bold leading-snug text-footer-green">{footerConfig.name}</p>
            <p className="max-w-lg">{footerConfig.description}</p>
            {socialLinks.length > 0 && <ul aria-label="Mạng xã hội" className="mt-5 flex flex-wrap gap-2">
              {socialLinks.map((item) => (
                <li key={item.label}>
                  <a href={item.href} {...EXTERNAL} aria-label={item.label} className={`grid h-9 w-9 place-items-center rounded-full font-bold text-white transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-wana-green-dark ${item.color}`}>
                    <span aria-hidden="true">{item.mark}</span>
                  </a>
                </li>
              ))}
            </ul>}
          </div>

          <div className="col-span-2 min-w-0 space-y-6 md:col-span-1">
            {footerConfig.addresses.map(({ label, value }) => (
              <div key={label}>
                <h2 className={HEADING}>{label}</h2>
                <address className="break-words not-italic text-footer-muted">{value}</address>
              </div>
            ))}
          </div>

          <div className="col-span-2 min-w-0 space-y-6 md:col-span-1">
            {footerConfig.contacts.map((item) => (
              <div key={item.label}>
                <h2 className={HEADING}>{item.label}</h2>
                <p className="break-words text-footer-muted">{item.value}</p>
              </div>
            ))}
          </div>

          <nav aria-label="Điều hướng" className="min-w-0">
            <h2 className={HEADING}>Điều hướng</h2>
            <ul className="space-y-2.5">
              {footerConfig.navigation.map(({ label, href }) => (
                <li key={href}><Link href={href} className={LINK}>{label}</Link></li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Hỗ trợ" className="min-w-0">
            <h2 className={HEADING}>Hỗ trợ</h2>
            <ul className="space-y-2.5">
              {footerConfig.support.map((item) => (
                <li key={item.label}>
                  {"external" in item ? (
                    <a href={item.href} className={LINK} {...EXTERNAL}>{item.label}</a>
                  ) : <Link href={item.href} className={LINK}>{item.label}</Link>}
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
      <div className="bg-footer-green px-4 py-3 text-center text-[14px] font-normal text-white">
        © {new Date().getFullYear()} {footerConfig.copyright}
      </div>
    </footer>
  );
}
