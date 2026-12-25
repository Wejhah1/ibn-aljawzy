import type { SeasonMark } from "@/lib/roster";

export interface Season {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  status: "current" | "archived";
  weekly_off_days: number[];
  state: SeasonState;
  /** لم يُنقل إليه الطلاب بعد، وينتقلون لحظة بدئه */
  carry?: boolean;
}
/** on: جارٍ. over: مضى آخر يوم ولم يُنهَ. ended: أُنهي وما زال معروضًا. ready: جُهّز ولم يبدأ. past: سابق. */
export type SeasonState = "on" | "over" | "ended" | "ready" | "past";
export const STATE_LABEL: Record<SeasonState, string> = { on: "الموسم الحالي", over: "انتهت أيامه", ended: "انتهى", ready: "جاهز للبدء", past: "موسم سابق" };

export function seasonState(s: { status: string; start_date: string; end_date: string }, mark: SeasonMark | undefined, today: string): SeasonState {
  if (s.status === "current") return mark?.endedAt ? "ended" : s.end_date < today ? "over" : "on";
  return mark?.carry || s.start_date > today ? "ready" : "past";
}
