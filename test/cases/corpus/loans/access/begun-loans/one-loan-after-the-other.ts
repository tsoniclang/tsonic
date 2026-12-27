function stop(): never { throw new Error("stop"); }
function set<T extends ImplicitlyCopyable>(a: mut<T | null>, v: T | null, n: int32): void { a = v; }
function f<T extends ImplicitlyCopyable>(x: mut<T | null>, v: T): int32 { set<T>(x, null, x === null ? stop() : 0); set<T>(x, v, x === null ? 0 : stop()); return x === null ? 2 : 1; }
export function run(): int32 { let x: int32 | null = 5; return f<int32>(x, 7); }