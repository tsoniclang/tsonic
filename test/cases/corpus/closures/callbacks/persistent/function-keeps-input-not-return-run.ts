class V implements Copyable {
  v: borrow<int32, x>;
  constructor(x: int32) {
    this.v = x;
  }
}
function pass(v: owned<V>): V { return move(v); }
export function run(n: int32): int32 {
  const k: (v: owned<V>) => V = pass;
  const v = k(new V(n));
  return v.v;
}