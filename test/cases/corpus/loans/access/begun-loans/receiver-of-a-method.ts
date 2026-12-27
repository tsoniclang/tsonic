function stop(): never { throw new Error("stop"); }
class A<T extends ImplicitlyCopyable> { v: T | null; constructor(v: T) { this.v = v; } clear(this: mut<A<T>>, n: int32): void { this.v = null; } }
function f<T extends ImplicitlyCopyable>(a: mut<A<T>>): int32 { a.clear(a.v === null ? stop() : 0); return a.v === null ? 1 : 2; }
export function run(): int32 { let a = new A<int32>(5); return f<int32>(a); }