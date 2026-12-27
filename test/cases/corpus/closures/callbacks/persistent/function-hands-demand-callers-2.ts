class V implements Copyable { v: borrow<int32, x>; constructor(x: int32) { this.v = x; } }
@reference
class Box { i: V; constructor(i: owned<V>) { this.i = move(i); } }
function store(v: owned<V>): V { new Box(copy(v)); return move(v); }
function g(v: owned<V>): V { return store(move(v)); }
function f(n: int32): void { g(new V(n)); }
export function main(): void {}