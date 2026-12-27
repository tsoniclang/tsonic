class Row { cells: int32[]; constructor(cells: owned<int32[]>) { this.cells = move(cells); } }
function count(a: string[]): uint32 { return a.count; }
export function run(): uint32 { return count(["a", "b"]) + new Row([1]).cells.count; }