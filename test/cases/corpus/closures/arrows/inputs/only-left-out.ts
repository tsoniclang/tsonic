function make<T>(call: (a: int32, b: T) => int32): int32 { return 1; }
export function run(): int32 { return make(a => a); }