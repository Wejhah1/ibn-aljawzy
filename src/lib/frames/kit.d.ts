export interface Frame {
  id: string;
  n: string;
  w: number;
  h: number;
}
export interface Theme {
  n: string;
  b: string;
  f: string;
  a: string;
  i: number;
}
type Win = [number, number, number, number];
type Ctx = CanvasRenderingContext2D;
export const FR: Frame[];
export const TH: Theme[];
export function setFont(f: string): void;
export function winsOf(f: Frame): Win[];
export function drawFrame(x: Ctx, f: Frame, t: Theme, o: { a?: string; b?: string }): void;
/** باركود دعم الحلقات في زاوية الإطار، بعد drawFrame */
export function badge(x: Ctx, f: Frame, t: Theme): void;
export function sample(x: Ctx, w: number, h: number, v?: number): void;
export function composed(x: Ctx, f: Frame, t: Theme, o: { a?: string; b?: string }, v?: number): void;
export function cl(x: number, a: number, b: number): number;
