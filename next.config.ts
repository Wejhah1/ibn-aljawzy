import type { NextConfig } from "next";

const day = 86400;
const nextConfig: NextConfig = {
  // صورة التقرير تُرسل من المتصفح إلى الخادم ثم إلى واتساب
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
  async headers() {
    return [
      // رسوم الهوية لا تتغير إلا نادرًا: تبقى في الجوال شهرًا بدل السؤال عنها في كل صفحة
      ...["/id/:path*", "/icons/:path*"].map((source) => ({ source, headers: [{ key: "Cache-Control", value: `public, max-age=${30 * day}, stale-while-revalidate=${30 * day}` }] })),
      // شريط أدوات Vercel يظهر فوق صفحات المعاينة ويبطئها
      ...(process.env.VERCEL_ENV === "preview" ? [{ source: "/:path*", headers: [{ key: "Content-Security-Policy", value: "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:" }] }] : []),
    ];
  },
};

export default nextConfig;
