function f(v: Slice<int32>, n: int32): int32 { return 1; }
function f(...v: Slice<int32>): int32 { return 2; }
export function run(): int32 { const l: int32[] = [1]; return f(...l); }