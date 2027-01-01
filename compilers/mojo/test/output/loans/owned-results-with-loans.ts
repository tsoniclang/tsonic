// Functions return owned objects that hold loans of their input, also inside an optional.
class Row<V> {
    readonly key: borrow<string, key>;
    readonly value: borrow<V, value>;
    constructor(key: string, value: V) {
        this.key = key;
        this.value = value;
    }
}
class Table<V> {
    private readonly keys: string[];
    private readonly values: V[];
    constructor(keys: owned<string[]>, values: owned<V[]>) {
        this.keys = move(keys);
        this.values = move(values);
    }
    count(): uint32 {
        return this.keys.len();
    }
    row(i: uint32): origins<Row<V> | null, this> {
        return i < this.keys.len() ? new Row<V>(this.keys[i], this.values[i]) : null;
    }
    rows(): origins<Walk<V>, this> {
        return new Walk<V>(this);
    }
}
class Walk<V> {
    private readonly table: borrow<Table<V>, table>;
    private at: uint32;
    constructor(table: Table<V>) {
        this.table = table;
        this.at = 0;
    }
    next(this: mut<Walk<V>>): origins<Row<V> | null, table> {
        const at = this.at;
        if (at === this.table.count()) {
            return null;
        }
        this.at += 1;
        return this.table.row(at);
    }
}
function total(table: Table<uint32[]>): uint32 {
    let sum: uint32 = 0;
    let walk = table.rows();
    while (true) {
        const row = walk.next();
        if (row === null) {
            break;
        }
        const extra: uint32 = row.key === "b" ? 10 : 20;
        sum += row.value.len() + extra;
    }
    return sum;
}
export function main(): void {
    const table = new Table<uint32[]>(["a", "b"], [[1], [2, 3]]);
    const names = new Table<string>(["x"], ["y"]);
    const row = names.row(0);
    if (total(table) !== 33 || row === null || row.value !== "y") {
        throw new Error("rows");
    }
}
