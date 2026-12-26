/** مقاس الصورة من رابطها، لتُحجز مساحتها قبل أن تصل. الروابط الخارجية القديمة بلا مقاس. */
export function photoSize(url: string) {
  const m = url.match(/^\/api\/photo\/([0-9a-f-]{36})-(\d+)x(\d+)$/);
  return m ? { id: m[1], width: Number(m[2]), height: Number(m[3]) } : null;
}
