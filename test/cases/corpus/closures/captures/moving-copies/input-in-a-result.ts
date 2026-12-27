function adder(k: int32): (x: int32) => int32 { return move((x: int32) => x + k); }
export function run(): int32 { const f = adder(2); return f(3); }