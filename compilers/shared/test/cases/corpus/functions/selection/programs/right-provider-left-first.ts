class Row {
    x: int32; y: int32;
    constructor(x: int32, y: int32) { this.x = x; this.y = y; }
}
class Column {
    x: int32; y: int32;
    constructor(x: int32, y: int32) { this.x = x; this.y = y; }
    static [operators.multiply](row: Row, col: Column): int32 {
        return row.x * col.x + row.y * col.y;
    }
}
function row(log: mut<int32>): Row { log = log * 10 + 1; return new Row(1, 2); }
function column(log: mut<int32>): Column { log = log * 10 + 2; return new Column(3, 4); }
export function dot(): int32 {
    let log: int32 = 0;
    const value = row(log) * column(log);
    return value * 100 + log;
}