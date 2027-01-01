// A generic cursor holds a loan of its list. Two element types need different bodies.
class List<V> {
    readonly rows: V[];
    constructor(rows: owned<V[]>) {
        this.rows = move(rows);
    }
}
class Cursor<V> {
    private readonly source: borrow<List<V>, source>;
    private at: uint32;
    constructor(source: List<V>) {
        this.source = source;
        this.at = 0;
    }
    next(this: mut<Cursor<V>>): borrow<V | null, source> {
        const at = this.at;
        if (at === this.source.rows.len()) {
            return null;
        }
        this.at += 1;
        return this.source.rows[at];
    }
}
class Row {
    readonly n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
export function main(): void {
    const names = new List<string>(["a", "bc"]);
    const rows = new List<Row>([new Row(1), new Row(2)]);
    const lists = new List<uint32[]>([[1, 2], [3]]);
    let sum: uint32 = 0;
    let name = new Cursor<string>(names);
    while (true) {
        const x = name.next();
        if (x === null) {
            break;
        }
        sum += x === "bc" ? 10 : 20;
    }
    let row = new Cursor<Row>(rows);
    while (true) {
        const x = row.next();
        if (x === null) {
            break;
        }
        sum += x.n;
    }
    let list = new Cursor<uint32[]>(lists);
    while (true) {
        const x = list.next();
        if (x === null) {
            break;
        }
        sum += x.len();
    }
    if (sum !== 36) {
        throw new Error("cursor");
    }
}
