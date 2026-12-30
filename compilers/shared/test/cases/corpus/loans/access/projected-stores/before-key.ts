class Row {
    items: int32[];
    writes: int32;
    constructor() {
        this.items = [3, 4];
        this.writes = 0;
    }
    [operators.index](this: Row, i: uint32): borrow<int32, this> {
        return this.items[i];
    }
    [operators.indexMut](this: mut<Row>, i: uint32): mut<int32, this> {
        this.writes += 1;
        return this.items[i];
    }
}
class Counter {
    n: int32;
    constructor() {
        this.n = 0;
    }
}
function side(c: mut<Counter>): int32 {
    c.n += 1;
    return 9;
}
function key(c: mut<Counter>): uint32 {
    c.n += 1;
    return 0;
}
export function run(): int32 {
    let c = new Counter();
    let rs: Row[] = [new Row()];
    try {
        rs[1][key(c)] = side(c);
    } catch (e) {}
    try {
        rs[1][key(c)] += side(c);
    } catch (e) {}
    let r = new Row();
    try {
        r[3] = side(c);
    } catch (e) {}
    return c.n + 10 * r.writes;
}
