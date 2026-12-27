class V implements Copyable { v: borrow<int32, x>; constructor(x: int32) { this.v = x; } }
@reference
class Box { i: V; constructor(i: owned<V>) { this.i = move(i); } }
function store(v: owned<V>): V { new Box(copy(v)); return move(v); }
function f(): void { const k: (v: owned<V>) => V = (v) => store(move(v)); }
export function main(): void {}