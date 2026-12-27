class V implements Copyable { v: borrow<int32, x>; constructor(x: int32) { this.v = x; } }
function pass(v: owned<V>): V { return move(v); }
function f(n: int32): V { return pass(new V(n)); }
export function main(): void {}