// An object reads what its owner only borrows. Afterwards the owner gives one of its own fields away.
import { move } from "lang:ownership";
class Log {
    count: uint32;
    constructor() {
        this.count = 0;
    }
}
class Rows {
    readonly names: string[];
    constructor() {
        this.names = ["a", "b"];
    }
}
class Entries {
    readonly rows: borrow<Rows, rows>;
    constructor(rows: Rows) {
        this.rows = rows;
    }
}
class Kept {
    rows: uint32[];
    constructor() {
        this.rows = [];
    }
}
function count(entries: Entries): uint32 {
    return entries.rows.names.len();
}
class Walk {
    private rows: borrow<Rows, rows>;
    private log: mut<Log, log>;
    private other: mut<Log, other>;
    private kept: Kept;
    constructor(rows: Rows, log: mut<Log>, other: mut<Log>) {
        this.rows = rows;
        this.log = log;
        this.other = other;
        this.kept = new Kept();
    }
    step(this: mut<Walk>): void {
        this.kept.rows.push(7);
        this.log.count += 1;
        this.other.count += 2;
    }
    finish(this: owned<Walk>): Kept {
        const entries = new Entries(this.rows);
        const before = count(entries);
        this.log.count += before;
        const empty = new Kept();
        const kept = move(this.kept);
        this.kept = move(empty);
        return move(kept);
    }
}
export function main(): void {
    const rows = new Rows();
    let log = new Log();
    let other = new Log();
    let walk = new Walk(rows, log, other);
    walk.step();
    const kept = move(walk).finish();
    if (kept.rows.len() !== 1 || log.count !== 3 || other.count !== 2) {
        throw new Error("finish");
    }
}
