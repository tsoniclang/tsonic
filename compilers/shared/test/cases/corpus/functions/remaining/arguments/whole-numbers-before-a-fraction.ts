function last<T extends Clone>(...v: Slice<T>): T { return v[v.len() - 1].clone(); }
export function run(): float64 { return last(1, 2.5, 3); }