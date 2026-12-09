import Image from "next/image";
import Link from "next/link";
import { Inter } from "next/font/google";
import { Headphones, Mail, Phone } from "lucide-react";
import { footerConfig } from "@/config/footer";

const footerFont = Inter({ subsets: ["latin", "vietnamese"], display: "swap" });
const HEADING = "mb-3 text-[18px] font-bold uppercase leading-tight text-footer-green min-[1280px]:text-[20px]";
const LINK = "break-words text-footer-ink no-underline transition-colors hover:text-footer-green hover:underline focus-visible:text-footer-green focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-footer-green";
const EXTERNAL = { target: "_blank", rel: "noopener noreferrer" };
const CONTACT_ICONS = { phone: Phone, support: Headphones, email: Mail };

export default function Footer() {
  const socialLinks = footerConfig.social.filter(({ href }) => href);
  return (
    <footer className={`${footerFont.className} overflow-hidden bg-white text-[16px] font-normal leading-[1.45] text-footer-ink min-[1280px]:text-[17px]`}>
      <div className="mx-auto w-full max-w-[1600px] px-4 sm:px-6 min-[1280px]:w-[90%] min-[1280px]:px-0">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 py-12 md:gap-x-10 md:py-16 min-[1280px]:grid-cols-[minmax(0,1.175fr)_minmax(0,1.25fr)_minmax(0,0.7fr)_minmax(0,0.4fr)] min-[1280px]:gap-x-12 min-[1280px]:pb-[66px] min-[1280px]:pt-[76px]">
          <div className="col-span-2 min-w-0 md:col-span-1">
            <Image src={footerConfig.logo} alt="Asia F&B" width={112} height={112} className="mx-auto mb-4 size-28 object-contain md:mx-0 md:ml-20 min-[1280px]:mb-3" />
            <p className="mb-3 text-[17px] font-bold leading-snug text-footer-green min-[1280px]:text-[18px]">{footerConfig.name}</p>
            <p className="max-w-[350px]">{footerConfig.description}</p>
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

          <div className="col-span-2 min-w-0 md:col-span-1">
            {footerConfig.addresses.map(({ label, value }) => (
              <div key={label}>
                <h2 className={HEADING}>{label}</h2>
                <address className="max-w-[350px] whitespace-pre-line break-words not-italic leading-6 text-footer-ink">{value}</address>
              </div>
            ))}
            <ul aria-label="Thông tin liên hệ" className="mt-4 space-y-4">
              {footerConfig.contacts.map((item) => {
                const Icon = CONTACT_ICONS[item.icon];
                return <li key={item.label} className="flex items-start gap-4 sm:gap-6">
                  <Icon aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-footer-green" strokeWidth={1.8} />
                  <span className="min-w-0">
                    <span className="font-bold text-footer-green">{item.label}:</span>{" "}
                    <a href={item.href} className={LINK}>{item.value}</a>
                  </span>
                </li>;
              })}
            </ul>
          </div>

          <nav aria-label="Điều hướng" className="min-w-0 min-[1280px]:text-[18px] min-[1280px]:leading-7">
            <h2 className={HEADING}>Điều hướng</h2>
            <ul className="space-y-2.5">
              {footerConfig.navigation.map(({ label, href }) => (
                <li key={href}><Link href={href} className={LINK}>{label}</Link></li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Hỗ trợ" className="min-w-0 min-[1280px]:text-[18px] min-[1280px]:leading-7">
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
      <div className="bg-footer-green px-4 py-2 text-center text-[14px] font-normal leading-6 text-white">
        © {new Date().getFullYear()} {footerConfig.copyright}
      </div>
    </footer>
  );
}
