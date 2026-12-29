class C { n: int32; constructor(n: int32) { this.n = n; } static [operators.add](a: C, b: C): C { return new C(a.n + b.n); } }
function next(c: mut<C>): C { c.n = 7; return new C(1); }
export function f(): void { let c = new C(1); c += next(c); }
export function main(): void {}