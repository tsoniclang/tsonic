function twice(p: { x: int32 }): int32 { return p.x * 2; }
export function run(n: int32): int32 { return twice({ x: n }); }