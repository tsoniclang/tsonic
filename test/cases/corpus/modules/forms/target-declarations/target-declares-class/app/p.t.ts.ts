export class S { n: int32; constructor(n: int32) { this.n = n; } get(): int32 { return this.n; } }
export function run(x: int32): int32 { const s = new S(x); return s.get(); }