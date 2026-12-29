class Row {
    values: int32[];
    constructor() { this.values = []; }
    push(this: mut<Row>, n: int32): void { this.values.push(n); }
    parts(this: mut<Row>, n: int32): void { this.values = [...this.values, n]; }
}
function add(rows: mut<int32[][]>, i: uint32, n: int32): void { rows[i].push(n); }
export function run(n: int32): int32 {
    let a: int32[] = [1, 2];
    a = [...a, n];
    let row = new Row();
    row.push(n);
    row.parts(n);
    let rows: int32[][] = [[0]];
    add(rows, 0, n);
    return a[2] + row.values[1] + rows[0][1];
}