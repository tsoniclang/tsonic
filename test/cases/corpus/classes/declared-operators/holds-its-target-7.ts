class C { n: int32; constructor(n: int32) { this.n = n; } @finish end(this: owned<C>): void {} static [operators.add](a: C, b: int32): C { return new C(a.n + b); } }
export function f(): void { let c = new C(1); c += 1; }
export function main(): void {}