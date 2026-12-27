function on(call: (a: int32, b: int32, c: () => void) => int32): int32 { return call(1, 2, () => { }); }
export function run(): int32 { return on(x => { return x; }); }