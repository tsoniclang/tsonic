class C { n: int32; constructor(n: int32) { this.n = n; } }
type U = { c: C, a: int32 } | { b: int32, c: C };
function read(c: C): int32 { return c.n; }
function f(x: U): int32 { return read(x.c); }
export function run(): int32 { return f({ c: new C(2), a: 1 }) * 10 + f({ b: 1, c: new C(3) }); }