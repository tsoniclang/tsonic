class Row {
    items: int32[];
    writes: int32;
    constructor() { this.items = [3, 4]; this.writes = 0; }
    [operators.index](this: Row, i: uint32): borrow<int32, this> { return this.items[i]; }
    [operators.indexMut](this: mut<Row>, i: uint32): mut<int32, this> { this.writes += 1; return this.items[i]; }
}
function index(n: mut<int32>): uint32 { n = n * 10 + 1; return 0; }
function value(n: mut<int32>): int32 { n = n * 10 + 2; return 5; }
export function run(): int32 {
    let r = new Row();
    let n: int32 = 0;
    r[index(n)] += value(n);
    return n * 100 + r.writes * 10 + r[0];
}
