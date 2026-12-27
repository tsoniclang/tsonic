type Point<T = int32> = { x: T };
function f<P extends Point>(p: P): int32 { return p.x; }
export function run(): int32 { return f({ x: 3 }); }