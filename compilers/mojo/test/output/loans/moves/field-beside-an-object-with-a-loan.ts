// An object holds a loan of one field. Afterwards another field of the same owner leaves.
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
    readonly rows: uint32[];
    constructor() {
        this.rows = [7];
    }
}
class Pair {
    rows: Rows;
    kept: Kept;
    constructor() {
        this.rows = new Rows();
        this.kept = new Kept();
    }
}
class Changer {
    private log: mut<Log, log>;
    private other: mut<Log, other>;
    constructor(log: mut<Log>, other: mut<Log>) {
        this.log = log;
        this.other = other;
    }
    add(this: mut<Changer>, n: uint32): void {
        this.log.count += n;
        this.other.count += 1;
    }
}
function count(entries: Entries): uint32 {
    return entries.rows.names.len();
}
function taken(changer: mut<Changer>, pair: owned<Pair>): Kept {
    const entries = new Entries(pair.rows);
    const before = count(entries);
    const empty = new Kept();
    const kept = move(pair.kept);
    pair.kept = move(empty);
    changer.add(before);
    return move(kept);
}
export function main(): void {
    let log = new Log();
    let other = new Log();
    let changer = new Changer(log, other);
    const kept = taken(changer, new Pair());
    if (kept.rows.len() !== 1 || log.count !== 2 || other.count !== 1) {
        throw new Error("taken");
    }
}
