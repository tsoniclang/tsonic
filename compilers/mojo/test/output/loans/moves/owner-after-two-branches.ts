// The owner moves on two ways after the last use of an object with its loan.
import { move } from "lang:ownership";
import { drop } from "lang:classes";
class Log {
    count: uint32;
    constructor() {
        this.count = 0;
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
class Rows {
    names: string[];
    constructor() {
        this.names = [];
    }
    @drop
    end(this: mut<Rows>): void {}
}
class Entries {
    readonly rows: borrow<Rows, rows>;
    constructor(rows: Rows) {
        this.rows = rows;
    }
}
function count(entries: Entries): uint32 {
    return entries.rows.names.len();
}
function total(rows: owned<Rows>): uint32 {
    return rows.names.len();
}
function build(changer: mut<Changer>): uint32 {
    let rows = new Rows();
    rows.names.push("a");
    const entries = new Entries(rows);
    const before = count(entries);
    if (before === 1) {
        const a = total(move(rows));
        changer.add(before);
        return a;
    }
    const after = total(move(rows));
    changer.add(before);
    return after;
}
export function main(): void {
    let log = new Log();
    let other = new Log();
    let changer = new Changer(log, other);
    if (build(changer) !== 1 || log.count !== 1) {
        throw new Error("rows");
    }
}
