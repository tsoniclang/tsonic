class V { a: borrow<int32, a>; b: borrow<int32, b>; constructor(a: int32, b: int32) { this.a = a; this.b = b; } }
async function f(x: int32): Task<V> { return new V(x, x); }
export function main(): void {}