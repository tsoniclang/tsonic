function swap([a, b]: int32[2]): int32 { return b * 10 + a; }
export function run(): int32 { return swap([1, 2]); }