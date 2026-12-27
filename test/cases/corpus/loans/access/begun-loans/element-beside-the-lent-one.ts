function stop(): never { throw new Error("stop"); }
function set<T extends ImplicitlyCopyable>(a: mut<T | null>, n: int32): void { a = null; }
function f<T extends ImplicitlyCopyable>(x: mut<(T | null)[]>): int32 { if (x[1] === null) return 3; set<T>(x[0], x[0] === null ? stop() : 0); return x[1] === null ? 2 : x[0] === null ? 1 : 4; }
export function run(): int32 { let x: (int32 | null)[] = [5, 6]; return f<int32>(x); }