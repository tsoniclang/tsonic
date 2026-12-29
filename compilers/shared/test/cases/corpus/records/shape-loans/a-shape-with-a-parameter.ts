class Box { v: int32; constructor() { this.v = 4; } }
function f<T, B>(b: B, other: T): int32 { return has<{ v: T }>(b) ? 1 : 0; }
export function run(): int32 { return f<int32, Box>(new Box(), 1) * 10 + f<string, Box>(new Box(), "a"); }