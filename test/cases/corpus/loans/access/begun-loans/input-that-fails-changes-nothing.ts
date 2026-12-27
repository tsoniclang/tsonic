function fail(): int32 { throw new Error("early"); }
function set<T extends ImplicitlyCopyable>(a: mut<T | null>, n: int32): void { a = null; }
function f<T extends ImplicitlyCopyable>(x: mut<T | null>): int32 { if (x === null) return 3; try { set<T>(x, fail()); } catch (e) { return x === null ? 2 : 1; } return 4; }
export function run(): int32 { let x: int32 | null = 5; return f<int32>(x); }