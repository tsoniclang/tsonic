class V implements Copyable { v: borrow<int32, x>; constructor(x: int32) { this.v = x; } }
function s(v: V): V { return copy(v); }
function f(n: int32): void { const v = new V(n); s(v); }
export function main(): void {}