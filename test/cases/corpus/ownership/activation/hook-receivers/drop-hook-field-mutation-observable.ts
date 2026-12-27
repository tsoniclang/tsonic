class Out { n: int32; constructor() { this.n = 0; } }
class W { x: mut<H>; constructor(x: mut<H>) { this.x = x; } }
function set(w: mut<W>): void {
  w.x.n = w.x.n + 2;
  w.x.out.n = w.x.n;
}
class H {
  n: int32;
  out: mut<Out>;
  constructor(n: int32, out: mut<Out>) { this.n = n; this.out = out; }
  @drop end(this: mut<H>): void {
    let w = new W(this);
    set(w);
  }
}
function make(n: int32, out: mut<Out>): void {
  let h = new H(n, out);
}
export function run(n: int32): int32 {
  let out = new Out();
  make(n, out);
  const first = out.n;
    make(n + 1, out);
  return first * 10 + out.n;
}