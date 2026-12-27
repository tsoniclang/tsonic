function f(...v: int32[2]): int32 { return 1; }
function f(...v: Slice<int32>): int32 { return 2; }
export function run(): int32 { const a: int32[2] = [1, 2]; const l: int32[] = [1]; return f(...a) * 10 + f(...l); }