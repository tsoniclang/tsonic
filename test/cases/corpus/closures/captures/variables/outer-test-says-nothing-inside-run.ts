class P { n: int32; constructor(n: int32) { this.n = n; } }
export function run(flag: boolean): int32 {
  let w: P | null = null;
  if (flag) { w = new P(5); }
  if (w !== null) {
    const k = (): int32 => {
      if (w === null) { return 0; }
      return w.n;
    };
    return k();
  }
  return 0;
}