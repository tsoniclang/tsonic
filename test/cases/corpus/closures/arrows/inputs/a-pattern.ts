type P = { x: int32, y: int32 };
function each(call: (p: P, i: int32) => int32): int32 { return call({ x: 3, y: 4 }, 1); }
export function run(): int32 { return each(({ x, y }) => x * 10 + y); }