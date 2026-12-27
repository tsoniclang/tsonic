class P {
  n: int32;
  m: int32;
  constructor(n: int32) { this.n = n; this.m = n; }
}
export function run(n: int32): int32 {
  let p = new P(n);
  let k = (): int32 => {
    const j = (): int32 => p.n;
    p.m = j() + 1;
    return p.m;
  };
  return k();
}