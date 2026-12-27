function two(...v: int32[2]): int32 { return v[0] * 10 + v[1]; }
export function run(): int32 { return two(1, 2); }