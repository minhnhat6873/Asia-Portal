import type { Metadata } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import "./globals.css";
import ToastProvider from "@/components/ui/ToastProvider";
import { AntdRegistry } from "@ant-design/nextjs-registry";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "vietnamese"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://asiafnb.vn"),
  title: "Asia Portal – Cổng thông tin nội bộ",
  description: "Cổng thông tin dành cho nhân viên Asia Food & Beverage.",
  openGraph: {
    type: "website",
    locale: "vi_VN",
    url: "https://asiafnb.vn",
    siteName: "Asia Portal",
    title: "Asia Portal – Cổng thông tin nội bộ",
    description: "Cổng thông tin dành cho nhân viên Asia Food & Beverage.",
    images: [{
      url: "/assets/images/asia-portal-share.png",
      width: 1200,
      height: 630,
      alt: "Asia Portal – Asia Food & Beverage",
    }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Asia Portal – Cổng thông tin nội bộ",
    description: "Cổng thông tin dành cho nhân viên Asia Food & Beverage.",
    images: ["/assets/images/asia-portal-share.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" data-scroll-behavior="smooth">
      <body
        className={`${inter.variable} ${geistMono.variable} antialiased bg-gray-50`}
      >
        {/* Collects Ant Design styles during server rendering (no unstyled flash). */}
        <AntdRegistry>{children}</AntdRegistry>
        <ToastProvider />
      </body>
    </html>
  );
}
