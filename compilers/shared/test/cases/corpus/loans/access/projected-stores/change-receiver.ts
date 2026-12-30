class Row {
    items: int32[];
    writes: int32;
    constructor() { this.items = [3, 4]; this.writes = 0; }
    [operators.index](this: Row, i: uint32): borrow<int32, this> { return this.items[i]; }
    [operators.indexMut](this: mut<Row>, i: uint32): mut<int32, this> { this.writes += 1; return this.items[i]; }
}
function change(r: mut<Row>): int32 { r.items[0] = 0; return 1; }
function check(): void { let r = new Row(); r[0] = change(r); }
