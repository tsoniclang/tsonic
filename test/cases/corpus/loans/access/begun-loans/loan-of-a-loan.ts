function stop(): never { throw new Error("stop"); }
function set<T extends ImplicitlyCopyable>(a: mut<T | null>, n: int32): void { a = null; }
function f<T extends ImplicitlyCopyable>(v: T): int32 { let x: T | null = v; let r: mut<T | null> = x; set<T>(r, r === null ? stop() : 0); if (r !== null) return 2; return x === null ? 1 : 3; }
export function run(): int32 { return f<int32>(5); }