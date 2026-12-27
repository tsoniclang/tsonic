class Row { cells: string[]; constructor() { this.cells = ["a", "b"]; } }
function made(): Row { return new Row(); }
export function run(): uint32 { let count: uint32 = 0; const row = new Row(); for (const cell of row.cells) count = count + 1; for (const cell of made().cells) count = count + 1; return count; }