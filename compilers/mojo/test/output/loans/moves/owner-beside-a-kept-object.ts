// An object that changes a log leaves on one branch only. Another owner that an object changed moves while both exist.
import { move } from "lang:ownership";
import { drop } from "lang:classes";
class Log {
    count: uint32;
    constructor() {
        this.count = 0;
    }
}
class Bodies {
    private log: mut<Log, log>;
    private names: string[];
    constructor(log: mut<Log>) {
        this.log = log;
        this.names = [];
    }
    @drop
    end(this: mut<Bodies>): void {}
    add(this: mut<Bodies>, n: uint32): void {
        this.log.count += n;
        this.names.push("b");
    }
    intoCount(this: owned<Bodies>): uint32 {
        return this.names.len();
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
    rows: mut<Rows, rows>;
    constructor(rows: mut<Rows>) {
        this.rows = rows;
    }
}
class Program {
    readonly rows: Rows;
    constructor(rows: owned<Rows>) {
        this.rows = move(rows);
    }
}
function fill(entries: mut<Entries>): uint32 {
    entries.rows.names.push("b");
    return entries.rows.names.len();
}
function checked(rows: Rows): uint32 {
    if (rows.names.len() === 0) {
        throw new Error("empty");
    }
    return rows.names.len();
}
function compile(inspecting: boolean): uint32 {
    let result: uint32 = 0;
    let rows = new Rows();
    let log = new Log();
    let bodies = new Bodies(log);
    let entries = new Entries(rows);
    bodies.add(fill(entries));
    if (inspecting) {
        result += move(bodies).intoCount();
    }
    const size = checked(rows);
    const program = new Program(move(rows));
    return result + size + checked(program.rows);
}
export function main(): void {
    if (compile(true) !== 3 || compile(false) !== 2) {
        throw new Error("rows");
    }
}
