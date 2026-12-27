function use(f: (n: int32) => int32): int32 { return f(2); }
export function run(): int32 { return use(async => async + 1); }