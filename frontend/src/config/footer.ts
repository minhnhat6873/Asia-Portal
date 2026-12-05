const whatsappUrl = "https://wa.me/84777999247";

export const footerConfig = {
  name: "ASIA FOOD AND BEVERAGE CO., LTD",
  logo: "/assets/images/asia-logo.png",
  description: "Asia F&B specializes in developing and distributing Vietnam-sourced food and beverage products worldwide. Bringing the Best of Vietnam to the World.",
  copyright: "Asia Food and Beverage Co., Ltd. All Rights Reserved.",
  addresses: [
    { label: "Trụ sở chính", value: "Administrative Center Urban Area, No. 2 Street No. 3, Khu Phố Nhị Đồng 2, Dĩ An, Hồ Chí Minh 75306, Vietnam" },
    { label: "Nhà máy", value: "D.21 Street, Chau Duc Industrial Zone, Trung Nghia Village, Nghia Thanh Ward, Ho Chi Minh City, Vietnam." },
  ],
  contacts: [
    { label: "Điện thoại", value: "(+84) 288 8899 247", href: "tel:+842888899247" },
    { label: "WhatsApp", value: "+84 777 999 247", href: whatsappUrl, external: true },
    { label: "Email", value: "inquiry@asiafnb.com", href: "mailto:inquiry@asiafnb.com" },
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
    { label: "Trợ giúp", href: "#" },
    { label: "Liên hệ IT", href: "#" },
    { label: "Đóng góp ý kiến", action: "feedback" },
    {
      label: "Vị trí",
      href: "https://www.google.com/maps/place//@10.8943109,106.7667012,17z/data=!3m1!4b1!4m3!3m2!1s0x3174d950dde268b1:0x95c49cc55d68d91d!12e1?entry=ttu&g_ep=EgoyMDI2MTAxNC4wIKXMDSoASAFQAw%3D%3D",
      external: true,
    },
  ],
} as const;
