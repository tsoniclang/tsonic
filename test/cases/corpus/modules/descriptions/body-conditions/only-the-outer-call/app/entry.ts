function read(v: int32): int32 { return v; }
export function run(): int32 { return unsafe(() => read(read(7))); }