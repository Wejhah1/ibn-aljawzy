/** صانع المنشورات كما هو من ملفاته في public/posts، يملأ الشاشة ورأسه منه */
export default function PostsPage() {
  return <iframe src="/posts/index.html" title="منشورات المجمع" allow="web-share; clipboard-write" className="block h-[calc(100dvh-88px-env(safe-area-inset-bottom))] w-full border-0 md:h-dvh" />;
}
