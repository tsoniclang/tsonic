class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
export function run(): int32 {
  let p = new P(1);
  let k = (): int32 => { p.n = 2; return p.n; };
  p.m = 3;
  return k() + p.m;
}