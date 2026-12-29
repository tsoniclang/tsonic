class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
class V { a: borrow<int32, a>; b: borrow<int32, b>; constructor(a: int32, b: int32) { this.a = a; this.b = b; } }
function* f(): Sequence<V> { const p = new P(1); yield new V(p.n, p.n); }
export function main(): void {}