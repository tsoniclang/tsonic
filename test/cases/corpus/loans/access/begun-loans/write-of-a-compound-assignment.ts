function stop(): never { throw new Error("stop"); }
class C<T extends ImplicitlyCopyable> { v: T | null; constructor(v: T | null) { this.v = v; } static [operators.add]<T extends ImplicitlyCopyable>(left: C<T>, right: int32): C<T> { return new C<T>(null); } }
function f<T extends ImplicitlyCopyable>(c: mut<C<T>>): int32 { c += c.v === null ? stop() : 1; return c.v === null ? 1 : 2; }
export function run(): int32 { let c = new C<int32>(5); return f<int32>(c); }