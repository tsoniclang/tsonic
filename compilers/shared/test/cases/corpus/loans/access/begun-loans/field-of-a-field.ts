function stop(): never { throw new Error("stop"); }
class A<T extends Copy> { v: T | null; constructor(v: T) { this.v = v; } }
class B<T extends Copy> { a: A<T>; constructor(v: T) { this.a = new A<T>(v); } }
function set<T extends Copy>(a: mut<A<T>>, n: int32): void { a.v = null; }
function f<T extends Copy>(b: mut<B<T>>): int32 { set<T>(b.a, b.a.v === null ? stop() : 0); return b.a.v === null ? 1 : 2; }
export function run(): int32 { let b = new B<int32>(5); return f<int32>(b); }