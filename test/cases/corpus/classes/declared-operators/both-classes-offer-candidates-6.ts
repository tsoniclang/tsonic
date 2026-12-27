class C { n: int32; constructor(n: int32) { this.n = n; } static [operators.add](a: C, b: float64): C { return new C(1); } }
export function f(n: int32): void { new C(1) + n; }
export function main(): void {}