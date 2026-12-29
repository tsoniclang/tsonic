class V {
  f: () => int32;
  constructor() { this.f = () => 1; }
}
class Holder {
  v: V;
  constructor() { this.v = new V(); }
}
function getV(t: mut<Holder>): mut<V, t> {
  return t.v;
}
function put<T>(t: mut<T>, g: owned<(t: mut<T>) => mut<V, t>>): void {
  g(t).f = () => 7;
}
export function run(n: int32): int32 {
  let h = new Holder();
  put<Holder>(h, getV);
  return h.v.f() + n;
}