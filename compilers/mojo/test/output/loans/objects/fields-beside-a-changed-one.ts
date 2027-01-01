// An object holds loans of two fields while a third field is changed.
class Table {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
class Signatures {
    readonly annotations: Table;
    constructor() {
        this.annotations = new Table(3);
    }
}
class Bindings {
    private readonly tree: Table;
    constructor() {
        this.tree = new Table(1);
    }
    syntax(): borrow<Table, this> {
        return this.tree;
    }
}
class Bounds {
    readonly syntax: borrow<Table, syntax>;
    readonly table: borrow<Table, table>;
    readonly annotations: borrow<Table, annotations>;
    constructor(syntax: Table, table: Table, annotations: Table) {
        this.syntax = syntax;
        this.table = table;
        this.annotations = annotations;
    }
}
function claim(bounds: Bounds, claimed: mut<Table>): boolean {
    claimed.n += bounds.syntax.n + bounds.table.n + bounds.annotations.n;
    return claimed.n === 6;
}
class Headers {
    private readonly table: Table;
    private readonly signatures: Signatures;
    private claimed: Table;
    constructor() {
        this.table = new Table(2);
        this.signatures = new Signatures();
        this.claimed = new Table(0);
    }
    validate(this: mut<Headers>, bindings: Bindings): boolean {
        const bounds = new Bounds(bindings.syntax(), this.table, this.signatures.annotations);
        return claim(bounds, this.claimed);
    }
}
export function main(): void {
    let headers = new Headers();
    if (!headers.validate(new Bindings())) {
        throw new Error("claims");
    }
}
