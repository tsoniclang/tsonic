function stop(): never { throw new Error("stop"); }
function set<T extends ImplicitlyCopyable>(a: mut<T | null>, n: int32): void { a = null; throw new Error("late"); }
function f<T extends ImplicitlyCopyable>(x: mut<T | null>): int32 { let n: int32 = 0; try { try { set<T>(x, x === null ? stop() : 0); } finally { n = x === null ? 1 : 2; } } catch (e) { return x === null ? n : 3; } return 4; }
export function run(): int32 { let x: int32 | null = 5; return f<int32>(x); }