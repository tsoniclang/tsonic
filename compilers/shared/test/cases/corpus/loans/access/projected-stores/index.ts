class Row {
    items: int32[];
    writes: int32;
    constructor() { this.items = [3, 4]; this.writes = 0; }
    [operators.index](this: Row, i: uint32): borrow<int32, this> { return this.items[i]; }
    [operators.indexMut](this: mut<Row>, i: uint32): mut<int32, this> { this.writes += 1; return this.items[i]; }
}
export function run(): int32 {
    let r = new Row();
    const n = r[0];
    r[0] = r[1];
    r[0] += r[1];
    return r.writes * 100 + n * 10 + r[0];
}
