class C { n: int32; constructor(n: int32) { this.n = n; } static [operators.add](a: C, b: int32): C { return new C(a.n + b); } }
export function f(): C { return 1 + new C(1); }
export function main(): void {}