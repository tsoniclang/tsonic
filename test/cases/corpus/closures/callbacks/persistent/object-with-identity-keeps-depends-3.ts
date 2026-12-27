class V implements Copyable { v: borrow<int32, x>; constructor(x: int32) { this.v = x; } }
@reference
class Box { i: V; constructor(i: owned<V>) { this.i = move(i); } }
function f(v: owned<V>): void { new Box(move(v)); }
export function main(): void {}