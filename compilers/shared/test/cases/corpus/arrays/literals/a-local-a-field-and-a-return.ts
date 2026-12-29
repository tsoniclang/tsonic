class Row { cells: float64[2]; constructor() { this.cells = [1, 2]; } }
export function run(): uint8[3] { const a: int64[2] = [1, 9007199254740993]; return [1, 2, uint8(a[0])]; }