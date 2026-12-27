export class A { n: int32; constructor(n: int32) { this.n = n; } get(): int32 { return this.n; } }
export function run(x: int32): int32 { const a = new A(x); return a.get(); }