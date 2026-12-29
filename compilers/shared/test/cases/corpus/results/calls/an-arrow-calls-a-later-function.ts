export function run(): int32 { const f = (x: int32) => later(x); return f(1); }
function later(x: int32) { return x + 1; }