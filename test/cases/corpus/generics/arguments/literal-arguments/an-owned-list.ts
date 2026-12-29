class Row<T> { cells: T[]; constructor(cells: owned<T[]>) { this.cells = move(cells); } }
function row<T>(cells: owned<T[]>): Row<T> { return new Row<T>(move(cells)); }
export function run(): uint32 { let a = row([1, 2]); a.cells.push(3); return a.cells.len(); }