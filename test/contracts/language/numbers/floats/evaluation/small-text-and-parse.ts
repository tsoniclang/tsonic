import { parseBfloat16, parseFloat16 } from "common:text";
export function show(x: string, y: string): string {
  const a = parseFloat16(x); const b = parseBfloat16(y);
  if (a === null || b === null) return `none`;
  return `${a} / ${b}`;
}