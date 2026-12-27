export function show(x: string, y: string): string {
  const a = float16.parse(x); const b = bfloat16.parse(y);
  if (a === null || b === null) return `none`;
  return `${a} / ${b}`;
}