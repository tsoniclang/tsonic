// An owner whose end can fail lends a part of itself on a path with other calls that can fail.
class Limit {
    left: int32;
    constructor(left: int32) {
        this.left = left;
    }
    spend(this: mut<Limit>): boolean {
        if (this.left === 0) {
            throw new Error("limit");
        }
        this.left -= 1;
        return true;
    }
}
class Row {
    readonly type: int32;
    constructor(type: int32) {
        this.type = type;
    }
}
class Rows {
    readonly expressions: Row[];
    private open: boolean;
    constructor(expressions: owned<Row[]>) {
        this.expressions = move(expressions);
        this.open = true;
    }
    at(i: uint32): borrow<Row, this> {
        return this.expressions[i];
    }
    close(this: mut<Rows>): void {
        if (!this.open) {
            throw new Error("closed twice");
        }
        this.open = false;
    }
}
function rowAt(rows: Row[], i: uint32, limit: mut<Limit>): borrow<Row, rows> {
    limit.spend();
    return rows[i];
}
function check(expected: int32 | null, early: boolean, limit: mut<Limit>): int32 | null {
    let rows = new Rows([new Row(1), new Row(2)]);
    try {
        if (early) {
            return null;
        }
        const type = expected ?? rowAt(rows.expressions, 1, limit).type;
        limit.spend();
        return type + rows.at(0).type;
    } finally {
        rows.close();
    }
}
export function main(): void {
    let limit = new Limit(3);
    if (check(null, true, limit) !== null) {
        throw new Error("early");
    }
    const first = check(null, false, limit);
    const second = check(5, false, limit);
    if (first === null || second === null || first !== 3 || second !== 6) {
        throw new Error("check");
    }
}
