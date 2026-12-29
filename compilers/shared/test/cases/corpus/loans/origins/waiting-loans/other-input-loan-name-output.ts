class P {
  a: int32;
  constructor(a: int32) { this.a = a; }
}
class View {
  n: borrow<int32>;
  constructor(n: int32) { this.n = n; }
}
function both(p: mut<P>, v: View): void {
  p.a = v.n;
}
export function run(n: int32): int32 {
  let p = new P(n);
  let q = new P(n + 5);
  const v = new View(q.a);
  const w: borrow<View> = v;
  both(p, w);
  return p.a;
}