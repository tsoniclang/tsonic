function f(): int32[] | null { return [2]; }
export function run(): int32[] { return comptime(f()) ?? [3]; }