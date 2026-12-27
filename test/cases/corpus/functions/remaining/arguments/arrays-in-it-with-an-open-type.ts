function cells<T extends Copyable>(...rows: Slice<T[2]>): T { return copy(rows[1][0]); }
export function run(): string { return cells(["a", "b"], ["c", "d"]); }