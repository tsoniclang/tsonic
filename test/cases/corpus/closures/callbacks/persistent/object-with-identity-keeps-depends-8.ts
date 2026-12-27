class V implements Copyable { v: borrow<int32, x>; constructor(x: int32) { this.v = x; } }
@reference
class Box { i: V; constructor(i: owned<V>) { this.i = move(i); } }
function f(b: mut<Box>, n: int32): void { b.i = new V(n); }
export function main(): void {}