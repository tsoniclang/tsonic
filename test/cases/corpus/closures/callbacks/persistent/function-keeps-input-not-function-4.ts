class V implements Copyable { v: borrow<int32, x>; constructor(x: int32) { this.v = x; } }
function pass(v: owned<V>): V { return move(v); }
function f(): void { const k: (v: owned<V>) => V = (v) => pass(move(v)); }
export function main(): void {}