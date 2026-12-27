import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import "./globals.css";
import { ServiceWorkerRegistration } from "@/components/pwa/service-worker-registration";

const ibmPlexSansArabic = IBM_Plex_Sans_Arabic({
  variable: "--font-ibm-plex-sans-arabic",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "مجمع الطرباق القرآني",
  description: "حلقات القرآن الكريم للطلاب في مسجد الطرباق",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/altarbaq-tab-on-light.png", type: "image/png", media: "(prefers-color-scheme: light)" },
      { url: "/icons/altarbaq-tab-on-dark.png", type: "image/png", media: "(prefers-color-scheme: dark)" },
    ],
    apple: "/icons/altarbaq-180.png",
  },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#12392B",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${ibmPlexSansArabic.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
