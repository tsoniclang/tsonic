class C { n: int32; constructor(n: int32) { this.n = n; } static [operators.add](a: C, b: int32): C { return new C(a.n + b); } }
class H { c: C; constructor() { this.c = new C(1); } look(this: H): void { this.c += 3; } }
export function f(): void {}
export function main(): void {}