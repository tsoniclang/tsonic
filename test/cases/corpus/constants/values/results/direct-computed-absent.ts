function f(): int32[] | null { return null; }
export function run(): int32[] { return comptime(f()) ?? [3]; }