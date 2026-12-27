class V implements Copyable { v: borrow<int32, x>; constructor(x: int32) { this.v = x; } }
@reference
class Box { i: V; constructor(i: owned<V>) { this.i = move(i); } }
function store(v: owned<V>): V { new Box(copy(v)); return move(v); }
function a(v: owned<V>, n: int32): origins<V, v> { if (n === 0) { return store(move(v)); } return b(move(v), n - 1); }
function b(v: owned<V>, n: int32): origins<V, v> { return a(move(v), n); }
function f(n: int32): void { b(new V(n), 3); }
export function main(): void {}