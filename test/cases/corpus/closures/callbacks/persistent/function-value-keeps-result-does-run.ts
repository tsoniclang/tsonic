class V implements Copyable {
  v: borrow<int32, x>;
  constructor(x: int32) {
    this.v = x;
  }
}
function get(v: V): int32 {
  return v.v;
}
function apply(k: (v: V) => int32, n: int32): int32 {
  const v = new V(n);
  return k(v);
}
export function run(n: int32): int32 {
  return apply(get, n);
}