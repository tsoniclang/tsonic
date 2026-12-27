class Out { n: int32; constructor() { this.n = 0; } }
class Tx {
  n: int32;
  out: mut<Out>;
  constructor(n: int32, out: mut<Out>) { this.n = n; this.out = out; }
  @finish end(this: owned<Tx>): void { this.out.n = this.n; }
}
export function run(n: int32): int32 {
  let out = new Out();
  let x: Tx | null = null;
  x = new Tx(n, out);
  move(x).end();
  return out.n * 2 + 1;
}