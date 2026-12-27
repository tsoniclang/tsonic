function f(...v: Slice<int32>) { return v[0]; }
export function run(): int32 { return f(6, 7); }