function on(call: (a: int32, b: int32, c: int32) => int32): int32 { return 1; }
function on(call: ((a: int32, b: int32) => int32) | null): int32 { return 2; }
export function run(): int32 { return on(x => x); }