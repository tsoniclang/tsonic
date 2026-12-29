export function run(x: int32): int32 {
  let v: int32 | null = x;
  if (v !== null) {
    try {
      if (x > 0) { throw new Error("x"); }
      v = null;
    } catch (e) {
      return v;
    }
  }
  return 0;
}