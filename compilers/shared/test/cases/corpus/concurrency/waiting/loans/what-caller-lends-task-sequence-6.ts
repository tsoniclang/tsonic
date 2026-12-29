async function pau(): Task<int32> { return 1; }
class V { a: borrow<int32, a>; b: borrow<int32, b>; constructor(a: int32, b: int32) { this.a = a; this.b = b; } }
function see(n: int32): int32 { return n; }
async function f(v: owned<V>): Task<int32> { await pau(); return see(v.a); }
function g(x: int32): void { f(new V(x, x)); }
export function main(): void {}