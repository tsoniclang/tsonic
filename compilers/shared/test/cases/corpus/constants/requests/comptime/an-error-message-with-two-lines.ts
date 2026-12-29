function fail(text: string): int32 { throw new Error(text); }
export function run(): int32 { return comptime(fail("left\nright")); }