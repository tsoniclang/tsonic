function cells<T extends Clone>(...rows: Slice<T[2]>): T { return rows[1][0].clone(); }
export function run(): string { return cells(["a", "b"], ["c", "d"]); }