class Out { n: int32; constructor() { this.n = 0; } }
class Work {
  n: int32;
  out: mut<Out>;
  constructor(n: int32, out: mut<Out>) { this.n = n; this.out = out; }
  @finish end(this: owned<Work>): void { this.out.n = this.n; }
}
class Holder {
  w: Work | null;
  constructor(n: int32, out: mut<Out>) { this.w = new Work(n, out); }
  @finish end(this: owned<Holder>): void {
    if (this.w !== null) move(this.w).end();
  }
}
export function run(n: int32): int32 {
  let out = new Out();
  const h = new Holder(n, out);
  move(h).end();
  return out.n * 2 + 1;
}