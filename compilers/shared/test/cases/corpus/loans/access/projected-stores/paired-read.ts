class Row {
    items: int32[];
    writes: int32;
    constructor() { this.items = [3, 4]; this.writes = 0; }
    [operators.index](this: Row, i: uint32): borrow<int32, this> { return this.items[1]; }
    [operators.indexMut](this: mut<Row>, i: uint32): mut<int32, this> { this.writes += 1; return this.items[i]; }
}
export function run(): int32 {
    let r = new Row();
    r[0] += 5;
    return r.writes * 10 + r.items[0];
}
