import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ICONS, type IconName } from "@/lib/id/icons";
import { asset, shamsa, shamsaSmall, tile, type CircleStyle } from "@/lib/id/circles";
import { medalArt } from "@/lib/id/levels";

// عناصر الهوية المشتركة. بلا "use client": تعمل في الخادم والمتصفح.

export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  const d = ICONS[name];
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} fill="none" strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className} style={{ flex: "none" }}>
      <path d={d[0]} stroke="currentColor" />
      {d[1] && <path d={d[1]} style={{ fill: "var(--a, currentColor)" }} />}
      {d[2] && <path d={d[2]} style={{ stroke: "var(--a, currentColor)" }} />}
    </svg>
  );
}

/** رسم من public/id */
export function Art({ k, w, alt = "", className, style }: { k: string; w: number; alt?: string; className?: string; style?: CSSProperties }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={k.startsWith("/") ? k : asset(k)} alt={alt} width={w} className={className} style={{ width: w, height: "auto", flex: "none", ...style }} />;
}
export const Shamsa = ({ i, w, tone = "c", className, style }: { i: number; w: number; tone?: "c" | "w"; className?: string; style?: CSSProperties }) => (
  <Art k={shamsa(i, tone)} w={w} className={className} style={style} />
);
export const ShamsaSmall = ({ i, w, tone = "c" }: { i: number; w: number; tone?: "c" | "w" }) => <Art k={shamsaSmall(i, tone)} w={w} />;
export const Medal = ({ name, w }: { name: string; w: number }) => <Art k={medalArt(name)} w={w} style={{ marginInline: "auto" }} />;

/** محراب بلون واحد يملأ حاويته */
export function Arch({ w, h, color }: { w: number; h: number; color: string }) {
  const s = Math.min(w * 0.62, h * 0.8);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
      <path fill={color} d={`M0 ${h}V${s}C0 ${s * 0.42} ${w * 0.3} ${s * 0.2} ${w / 2} 0C${w * 0.7} ${s * 0.2} ${w} ${s * 0.42} ${w} ${s}V${h}Z`} />
    </svg>
  );
}

export function Pattern({ i = -1 }: { i?: number }) {
  return <div className="pt" aria-hidden style={{ backgroundImage: `url(${tile(i)})`, backgroundSize: i < 0 ? "190px 100px" : "92px" }} />;
}

/** متغيرات لون الحلقة، توضع على حاوية الصفحة */
export const circleVars = (s: CircleStyle) => ({ "--c": s.color, "--l": s.tint }) as CSSProperties;

export function Head({
  title,
  sub,
  i = -1,
  round,
  back,
  onBack,
  actions,
  children,
}: {
  title: ReactNode;
  sub?: ReactNode;
  i?: number;
  round?: boolean;
  back?: string;
  /** رجوع داخل الشاشة نفسها */
  onBack?: () => void;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className={`hd print:hidden${round ? " r" : ""}`}>
      <Pattern i={i} />
      <div className="hb">
        {back && (
          <Link href={back} className="ib" aria-label="رجوع">
            <Icon name="رجوع" size={22} className="turn" />
          </Link>
        )}
        {onBack && (
          <button type="button" onClick={onBack} className="ib" aria-label="رجوع">
            <Icon name="رجوع" size={22} className="turn" />
          </button>
        )}
        <h1>{title}</h1>
        {actions}
      </div>
      {sub && <p className="sub">{sub}</p>}
      {children}
    </header>
  );
}

export function Section({ title, link, children, className }: { title: ReactNode; link?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`sec ${className ?? ""}`}>
      <div className="h">
        <h2>{title}</h2>
        {link}
      </div>
      {children}
    </section>
  );
}

export function Sq({ icon, fg, bg }: { icon: IconName; fg?: string; bg?: string }) {
  return (
    <span className="sq" style={fg ? ({ background: bg, color: fg, "--a": fg } as CSSProperties) : undefined}>
      <Icon name={icon} size={25} />
    </span>
  );
}

export function Row({
  start,
  title,
  sub,
  end,
  href,
  onClick,
}: {
  start?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  end?: ReactNode;
  href?: string;
  onClick?: () => void;
}) {
  const body = (
    <>
      {start}
      <span className="x">
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </span>
      {end}
    </>
  );
  if (href)
    return (
      <Link href={href} prefetch={false} className="li">
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className="li">
        {body}
      </button>
    );
  return <div className="li">{body}</div>;
}
export const Go = () => <Icon name="دخول" size={18} className="turn" />;

export const STATUS = {
  present: { label: "حاضر", icon: "حاضر", fg: "var(--grn)", bg: "var(--grnl)" },
  late: { label: "متأخر", icon: "متأخر", fg: "var(--amb)", bg: "var(--ambl)" },
  absent: { label: "غائب", icon: "غائب", fg: "var(--red)", bg: "var(--redl)" },
  excused: { label: "مستأذن", icon: "مستأذن", fg: "var(--blu)", bg: "var(--blul)" },
} as const satisfies Record<string, { label: string; icon: IconName; fg: string; bg: string }>;
export type Status = keyof typeof STATUS;
export const STATUS_KEYS = Object.keys(STATUS) as Status[];

/** وردة الأجزاء الثلاثين */
export function JuzRing({ done, style: s, w = 264 }: { done: number; style: CircleStyle; w?: number }) {
  return (
    <div className="relative mx-auto" style={{ width: w, height: w, maxWidth: "100%" }}>
      <svg viewBox="-8 -8 416 416" width="100%" height="100%" role="img" aria-label={`${done} من 30 جزءًا`}>
        {Array.from({ length: 30 }, (_, k) => (
          <g key={k} transform={`rotate(${k * 12} 200 200)`}>
            <path d="M200 26C214 46 217 74 211 104L200 118L189 104C183 74 186 46 200 26Z" fill={k < done ? s.color : k === done ? "#DDB465" : s.tint} />
            <text x="200" y="14" textAnchor="middle" transform={`rotate(${-k * 12} 200 10)`} fontSize="14" fill="#12392B">
              {30 - k}
            </text>
          </g>
        ))}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center leading-[1.15]">
        <b style={{ fontSize: w * 0.15, color: s.color }}>{done}</b>
        <small>من 30 جزءًا</small>
      </div>
    </div>
  );
}

export interface PodiumEntry {
  name: string;
  circle: number;
  value: string;
}
/** الثلاثة الأوائل على محاريب: الثاني والأول والثالث */
export function Podium({ top }: { top: PodiumEntry[] }) {
  return (
    <div className="pos">
      {([[1, 150, "#C3DAC6"], [0, 196, "#DDB465"], [2, 124, "#D9A27A"]] as const).map(([k, h, c]) =>
        top[k] ? (
          <div key={k} className="ar" style={{ height: h }}>
            <Arch w={110} h={h} color={c} />
            <div className="in" style={{ color: "var(--deep)", gap: 0, paddingBottom: 10, lineHeight: 1.35 }}>
              <Shamsa i={top[k].circle} w={k === 0 ? 50 : 40} />
              <span>{top[k].name}</span>
              <b style={{ fontSize: 22, lineHeight: 1.3 }}>{top[k].value}</b>
              <small>{["الأول", "الثاني", "الثالث"][k]}</small>
            </div>
          </div>
        ) : (
          <span key={k} />
        )
      )}
    </div>
  );
}
