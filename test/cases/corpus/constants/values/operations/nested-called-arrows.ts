function apply(f: () => int32): int32 { return f(); }
const value = comptime(apply(() => apply(() => 3)));
export function run(): int32 { return value; }