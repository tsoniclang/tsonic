@reference class A { n: int32; constructor(n: int32) { this.n = n; } }
function same(x: A, y: A): boolean { return x === y; }
export function f(): int32 { const a = new A(1); const b = new A(1); return (same(a, a) ? 1 : 0) + (same(a, b) ? 10 : 0) + (a !== b ? 100 : 0) + (new A(1) === new A(1) ? 1000 : 0); }