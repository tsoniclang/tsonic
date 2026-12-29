@reference class A { n: int32; constructor(n: int32) { this.n = n; } }
export function f(): boolean { let a = new A(1); return same(a, a); }
function same(x: A | null, y: A): boolean { return x !== null && x === y; }