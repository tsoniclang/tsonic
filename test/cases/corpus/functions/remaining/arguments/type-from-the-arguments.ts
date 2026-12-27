function last<T extends Copyable>(...v: Slice<T>): T { return copy(v[v.count - 1]); }
export function run(): string { return last("a", "b") + `${last(1, 2)}`; }