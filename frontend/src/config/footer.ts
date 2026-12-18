type SupportLink = { label: string; href: string; external?: boolean };

export const footerConfig = {
  name: "ASIA FOOD AND BEVERAGE CO., LTD",
  logo: "/assets/images/asia-logo.webp",
  description: "Asia F&B specializes in developing and distributing Vietnam-sourced food and beverage products worldwide. Bringing the Best of Vietnam to the World.",
  copyright: "Asia Food and Beverage Co., Ltd. All Rights Reserved.",
  addresses: [
    { label: "Trụ sở chính", value: "Head Office: No. 2, Street No. 3,\nDi An Administrative Center Urban Area,\nNhi Dong 2 Quarter, Di An Ward,\nHo Chi Minh City" },
  ],
  contacts: [
    { label: "Điện thoại", value: "(+84) 288 8899 247", href: "tel:+842888899247", icon: "phone" },
    { label: "CSKH", value: "1900 5189", href: "tel:19005189", icon: "support" },
    { label: "Email", value: "cs@asiafnb.com", href: "mailto:cs@asiafnb.com", icon: "email" },
  ],
  social: [
    { label: "Facebook", href: "", color: "bg-blue-700", mark: "f" },
    { label: "YouTube", href: "", color: "bg-red-700", mark: "▶" },
    { label: "LinkedIn", href: "", color: "bg-sky-800", mark: "in" },
  ],
  navigation: [
    { label: "Trang chủ", href: "/user" },
    { label: "Nhân viên", href: "/user/employees" },
    { label: "Truyền thông", href: "/user/news" },
    { label: "Về Á Châu", href: "/user/about-asia" },
  ],
  support: [
    {
      label: "Vị trí",
      href: "https://www.google.com/maps/place//@10.8943109,106.7667012,17z/data=!3m1!4b1!4m3!3m2!1s0x3174d950dde268b1:0x95c49cc55d68d91d!12e1?entry=ttu&g_ep=EgoyMDI2MTAxNC4wIKXMDSoASAFQAw%3D%3D",
      external: true,
    },
  ] as SupportLink[],
} as const;
