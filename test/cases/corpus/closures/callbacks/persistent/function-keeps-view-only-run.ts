class V implements Copyable {
  v: borrow<int32, x>;
  constructor(x: int32) {
    this.v = x;
  }
}
function s(v: V): V { return copy(v); }
export function run(n: int32): int32 {
  const v = new V(n);
  const w = s(v);
  return w.v;
}