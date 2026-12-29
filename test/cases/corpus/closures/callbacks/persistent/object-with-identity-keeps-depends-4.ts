class V implements Clone { v: borrow<int32, x>; constructor(x: int32) { this.v = x; } }
@reference
class Box { i: V; constructor(i: owned<V>) { this.i = move(i); } }
function f(v: V): void { new Box(v.clone()); }
export function main(): void {}