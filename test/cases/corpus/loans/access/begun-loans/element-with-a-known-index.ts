function stop(): never { throw new Error("stop"); }
function set<T extends ImplicitlyCopyable>(a: mut<T | null>, n: int32): void { a = null; }
function f<T extends ImplicitlyCopyable>(x: mut<(T | null)[]>): int32 { set<T>(x[0], x[0] === null ? stop() : 0); return x[0] === null ? 1 : 2; }
export function run(): int32 { let x: (int32 | null)[] = [5]; return f<int32>(x); }