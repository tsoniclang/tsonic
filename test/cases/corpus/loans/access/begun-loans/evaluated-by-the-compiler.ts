function stop(): never { throw new Error("stop"); }
function set<T extends ImplicitlyCopyable>(a: mut<T | null>, n: int32): void { a = null; }
function f<T extends ImplicitlyCopyable>(v: T): int32 { let x: T | null = v; set<T>(x, x === null ? stop() : 0); return x === null ? 1 : 2; }
const k: int32 = f<int32>(5);
export function run(): int32 { return k; }