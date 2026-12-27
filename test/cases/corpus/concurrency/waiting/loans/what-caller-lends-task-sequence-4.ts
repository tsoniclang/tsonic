class V { a: borrow<int32, a>; b: borrow<int32, b>; constructor(a: int32, b: int32) { this.a = a; this.b = b; } }
function* f(v: owned<V>): Sequence<int32> { yield 1; }
function g(x: int32): void { f(new V(x, x)); }
export function main(): void {}