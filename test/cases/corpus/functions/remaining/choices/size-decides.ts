function f(...v: int32[2]): int32 { return 1; }
function f(...v: Slice<int32>): int32 { return 2; }
export function run(): int32 { return f(1, 2, 3); }