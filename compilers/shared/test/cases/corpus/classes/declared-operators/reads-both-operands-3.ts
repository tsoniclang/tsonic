class C { n: int32; constructor(n: int32) { this.n = n; } static [operators.add](a: C, b: C): borrow<C, a> { return a; } }
export function f(): void { let c = new C(1); const d = new C(2); c += d; }
export function main(): void {}