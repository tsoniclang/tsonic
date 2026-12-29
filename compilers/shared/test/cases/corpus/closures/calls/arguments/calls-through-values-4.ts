interface Has { get(): int32; }
class G implements Has { n: int32; constructor(n: int32) { this.n = n; } get(): int32 { return this.n; } }
export function f(a: int32): int32 { const h: Has = new G(a); const k = (): int32 => h.get() + 1; return k() * k(); }