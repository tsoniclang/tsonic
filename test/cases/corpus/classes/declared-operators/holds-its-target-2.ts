class C { n: int32; constructor(n: int32) { this.n = n; } static [operators.add](a: C, b: int32): C { return new C(a.n + b); } }
function change(c: mut<C>): int32 { c.n = 5; return 1; }
export function f(): void { let c = new C(1); c += c.n; c += change(c); }
export function main(): void {}