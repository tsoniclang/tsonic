function on(call: (a: int32, b: int32, c: () => int32) => int32): int32 { return call(1, 2, () => 3); }
export function run(): int32 { return on(() => 1); }