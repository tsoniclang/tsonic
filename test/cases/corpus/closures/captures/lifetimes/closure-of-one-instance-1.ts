class P { n: int32; constructor(n: int32) { this.n = n; } }
interface Sized { size(): int32; }
class One implements Sized { constructor() {} size(): int32 { return 1; } }
class Two implements Sized { p: P; constructor(n: int32) { this.p = new P(n); } size(): int32 { return this.p.n; } }
function times<T extends Sized>(t: T, n: int32): int32 { let sum: int32 = 0; const one = (): int32 => t.size(); for (let i: int32 = 0; i < n; i += 1) sum += one(); return sum; }
export function f(n: int32): int32 { return times(new One(), n) * 100 + times(new Two(n), n); }