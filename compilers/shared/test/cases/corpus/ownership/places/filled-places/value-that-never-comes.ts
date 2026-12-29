function stop(): never { throw new Error("no"); }
function f(x: int32 | null): int32 { let r = x; r ??= stop(); return r; }
export function run(): int32 { return f(6); }