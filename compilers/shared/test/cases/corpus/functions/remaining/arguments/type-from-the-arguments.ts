function last<T extends Clone>(...v: Slice<T>): T { return v[v.len() - 1].clone(); }
export function run(): string { return last("a", "b") + `${last(1, 2)}`; }