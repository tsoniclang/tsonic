class C { n: int32; constructor(n: int32) { this.n = n; } static [operators.add](a: C, b: int32): C | null { return new C(a.n + b); } }
export function f(): void { let c: C | null = new C(1); if (c !== null) c += 1; }
export function main(): void {}