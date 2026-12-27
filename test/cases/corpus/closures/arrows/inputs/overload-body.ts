class P { n: int32; constructor() { this.n = 3; } }
function on(call: (a: int32) => int32): int32 { return call(1); }
function on(call: (a: P, b: int32) => int32): int32 { return call(new P(), 2) * 10; }
export function run(): int32 { return on(x => x.n) + on(x => x + 1); }