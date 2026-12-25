import type { Board } from "./boards";

/**
 * يحوّل اللوحة إلى صورة PNG داخل المتصفح. اللوحات كلها أنماط داخلية، فيكفي تضمين صورها
 * وخط الهوية في SVG واحد ثم رسمه، دون نسخ أنماط الصفحة كلها عنصرًا عنصرًا.
 */
const cache = new Map<string, Promise<string>>();
function dataUrl(url: string) {
  const abs = new URL(url, location.origin).href;
  let p = cache.get(abs);
  if (!p) {
    p = fetch(abs)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then(
        (b) =>
          new Promise<string>((ok, no) => {
            const f = new FileReader();
            f.onload = () => ok(f.result as string);
            f.onerror = no;
            f.readAsDataURL(b);
          })
      );
    p.catch(() => cache.delete(abs));
    cache.set(abs, p);
  }
  return p;
}
const EMPTY = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
const URLS = /url\((['"]?)(?!data:)([^'")]+)\1\)/g;

async function inlineUrls(css: string, base = location.origin) {
  const found = [...css.matchAll(URLS)];
  const got = await Promise.all(found.map((m) => dataUrl(new URL(m[2], base).href).catch(() => EMPTY)));
  let i = 0;
  return css.replace(URLS, () => `url("${got[i++]}")`);
}

/** قواعد خط الهوية من أوراق أنماط الصفحة، بملفاتها */
let fonts: Promise<{ css: string; family: string }> | null = null;
function fontCss() {
  return (fonts ??= (async () => {
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-ibm-plex-sans-arabic").trim() || getComputedStyle(document.querySelector(".id-page") ?? document.body).fontFamily;
    const name = family.split(",")[0].replace(/['"]/g, "").trim();
    const rules: string[] = [];
    for (const sheet of document.styleSheets) {
      let list: CSSRuleList;
      try {
        list = sheet.cssRules;
      } catch {
        continue;
      }
      for (const r of list)
        if (r instanceof CSSFontFaceRule && r.style.getPropertyValue("font-family").replace(/['"]/g, "").trim() === name && /U\+(0600|0000)/i.test(r.style.getPropertyValue("unicode-range") || "U+0000"))
          rules.push(await inlineUrls(r.cssText, sheet.href ?? location.origin));
    }
    return { css: rules.join(""), family };
  })());
}

export async function boardToPng(board: Board, ratio: number): Promise<Blob> {
  const box = new DOMParser().parseFromString(`<div>${board.html}</div>`, "text/html").body.firstElementChild!;
  const [{ css, family }] = await Promise.all([
    fontCss(),
    ...[...box.querySelectorAll("img")].map(async (i) => i.setAttribute("src", await dataUrl(i.getAttribute("src")!).catch(() => EMPTY))),
    ...[...box.querySelectorAll('[style*="url("]')].map(async (e) => e.setAttribute("style", await inlineUrls(e.getAttribute("style")!))),
  ]);
  const root = box as HTMLElement;
  root.style.setProperty("--font-ibm-plex-sans-arabic", family);
  const w = Math.round(board.w * ratio);
  const h = Math.round(board.h * ratio);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${board.w} ${board.h}"><foreignObject x="0" y="0" width="${board.w}" height="${board.h}"><style xmlns="http://www.w3.org/1999/xhtml">${css.replace(/&/g, "&amp;").replace(/</g, "&lt;")}*{box-sizing:border-box;margin:0;padding:0;border:0 solid}img,svg{display:block;vertical-align:middle}b{font-weight:700}</style>${new XMLSerializer().serializeToString(root)}</foreignObject></svg>`;
  const im = new Image();
  im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await im.decode();
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  x.drawImage(im, 0, 0, w, h);
  // سفاري يرسم أول مرة قبل أن تجهز الصور والخط داخل SVG
  if (/^((?!chrome|android).)*safari/i.test(navigator.userAgent))
    for (let k = 0; k < 3; k++) {
      await new Promise((r) => setTimeout(r, 180));
      x.clearRect(0, 0, w, h);
      x.drawImage(im, 0, 0, w, h);
    }
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("empty"))), "image/png"));
}
