function f(a: int32 | null): int32 { return 1; }
function f(...v: Slice<int32>): int32 { return 2; }
export function run(): int32 { return f(5) * 10 + f(5, 6); }