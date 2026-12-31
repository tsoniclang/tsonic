function note(): void {}
export function run(x: int32): int32 {
  let v: int32 | null = x;
  if (x < 0) { v = null; }
  try {
    try {
      note();
    } finally {
      if (v === null) { throw new Error("null"); }
    }
  } catch {
    return 0;
  }
  return v;
}