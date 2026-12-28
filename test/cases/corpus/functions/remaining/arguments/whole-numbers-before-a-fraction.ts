function last<T extends Copyable>(...v: Slice<T>): T { return copy(v[v.len() - 1]); }
export function run(): float64 { return last(1, 2.5, 3); }