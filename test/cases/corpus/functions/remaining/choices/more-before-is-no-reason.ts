function f(a: int32, ...v: Slice<int32>): int32 { return 1; }
function f(...v: Slice<int32>): int32 { return 2; }
export function run(): int32 { return f(1, 2); }