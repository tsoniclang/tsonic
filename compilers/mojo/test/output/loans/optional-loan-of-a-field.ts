// A function returns an optional loan of a field from another function that gives a plain loan.
class Layout {
    readonly size: int32;
    constructor(size: int32) {
        this.size = size;
    }
}
function rowAt(rows: Layout[], i: uint32): borrow<Layout, rows> {
    return rows[i];
}
class Table {
    private readonly rows: Layout[];
    constructor() {
        this.rows = [new Layout(3), new Layout(5)];
    }
    layout(i: uint32): borrow<Layout | null, this> {
        if (i >= this.rows.len()) {
            return null;
        }
        return rowAt(this.rows, i);
    }
}
class Program {
    private readonly table: Table;
    constructor() {
        this.table = new Table();
    }
    layout(i: uint32): borrow<Layout | null, this> {
        return this.table.layout(i);
    }
}
export function main(): void {
    const program = new Program();
    const second = program.layout(1);
    if (second === null || second.size !== 5 || program.layout(2) !== null) {
        throw new Error("layout");
    }
}
