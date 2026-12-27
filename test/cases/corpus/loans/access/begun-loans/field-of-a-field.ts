function stop(): never { throw new Error("stop"); }
class A<T extends ImplicitlyCopyable> { v: T | null; constructor(v: T) { this.v = v; } }
class B<T extends ImplicitlyCopyable> { a: A<T>; constructor(v: T) { this.a = new A<T>(v); } }
function set<T extends ImplicitlyCopyable>(a: mut<A<T>>, n: int32): void { a.v = null; }
function f<T extends ImplicitlyCopyable>(b: mut<B<T>>): int32 { set<T>(b.a, b.a.v === null ? stop() : 0); return b.a.v === null ? 1 : 2; }
export function run(): int32 { let b = new B<int32>(5); return f<int32>(b); }