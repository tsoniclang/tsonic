function stop(): never { throw new Error("stop"); }
function set<T extends ImplicitlyCopyable>(a: mut<T | null>, b: mut<T | null>, n: int32): void { a = null; b = null; }
function f<T extends ImplicitlyCopyable>(x: mut<T | null>, y: mut<T | null>): int32 { set<T>(x, y, x === null || y === null ? stop() : 0); return x === null && y === null ? 1 : 2; }
export function run(): int32 { let x: int32 | null = 5; let y: int32 | null = 6; return f<int32>(x, y); }