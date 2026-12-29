type F = (x: int32) => int32;
function run(k: F | null, x: int32): int32 { return k === null ? -1 : k(x); }
export function f(a: int32): int32 { return run(x => x + a, 4) * 10 + run(null, 1); }