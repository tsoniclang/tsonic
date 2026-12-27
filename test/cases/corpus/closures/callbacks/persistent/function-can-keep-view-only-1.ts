class V implements Copyable { v: borrow<int32, x>; constructor(x: int32) { this.v = x; } }
@reference
class Box { i: V; constructor(i: owned<V>) { this.i = move(i); } }
function s(v: V): Box { return new Box(copy(v)); }
function f(): void { let n = 1; const v = new V(n); s(v); }
export function main(): void {}