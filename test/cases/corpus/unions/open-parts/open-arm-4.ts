class B { m: int32; constructor(m: int32) { this.m = m; } }
class H<T extends ImplicitlyCopyable> { v: T | B; constructor(v: owned<T | B>) { this.v = move(v); } }
export function f(): int32 { let x = new H<int32>(1); return is<B>(x.v) ? 1 : 2; }