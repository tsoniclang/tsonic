class V implements Copyable {
  v: borrow<int32, x>;
  constructor(x: int32) {
    this.v = x;
  }
}
function pass(v: owned<V>): V { return move(v); }
function make(n: int32): V { return pass(new V(n)); }
export function run(n: int32): int32 {
  const v = make(n);
  return v.v;
}