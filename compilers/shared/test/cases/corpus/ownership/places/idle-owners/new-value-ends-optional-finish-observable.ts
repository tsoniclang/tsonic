class Out { n: int32; constructor() { this.n = 0; } }
class Work {
  n: int32;
  out: mut<Out>;
  constructor(n: int32, out: mut<Out>) { this.n = n; this.out = out; }
  @finish end(this: owned<Work>): void { this.out.n = this.n; }
}
export function run(n: int32, b: boolean): int32 {
  let out = new Out();
  let w: Work | null = b ? new Work(n, out) : null;
  if (w === null) { w = new Work(n + 10, out); }
  move(w).end();
  return out.n * 2 + 1;
}