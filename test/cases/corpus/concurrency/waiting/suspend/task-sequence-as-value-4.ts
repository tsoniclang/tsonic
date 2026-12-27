class V { a: borrow<int32, a>; b: borrow<int32, b>; constructor(a: int32, b: int32) { this.a = a; this.b = b; } }
function see(n: int32): int32 { return n; }
async function f(x: V): Task<int32> { return see(x.a); }
export function main(): void {}