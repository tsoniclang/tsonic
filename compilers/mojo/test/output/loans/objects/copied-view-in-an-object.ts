// An object stores a copy of a small view with loans, and a context takes a record for change beside it.
import { Copy } from "lang:capabilities";

class Rows {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
class Parts implements Copy {
    readonly rows: borrow<Rows, rows>;
    readonly names: borrow<Rows, names>;
    constructor(rows: Rows, names: Rows) {
        this.rows = rows;
        this.names = names;
    }
}
class Headers {
    private reports: mut<Rows, reports>;
    constructor(reports: mut<Rows>) {
        this.reports = reports;
    }
    add(this: mut<Headers>, n: int32): void {
        this.reports.n += n;
    }
}
class Context {
    private readonly parts: origins<Parts, parts>;
    private headers: mut<Headers, headers>;
    private trials: mut<Rows, trials>;
    private readonly limit: int32;
    constructor(parts: Parts, headers: mut<Headers>, trials: mut<Rows>, limit: int32) {
        this.parts = parts;
        this.headers = headers;
        this.trials = trials;
        this.limit = limit;
    }
    run(this: mut<Context>): void {
        this.headers.add(this.parts.rows.n);
        this.trials.n += this.parts.names.n + this.limit;
    }
}
function build(rows: Rows, names: Rows, trials: mut<Rows>): int32 {
    let reports = new Rows(0);
    {
        let headers = new Headers(reports);
        const parts = new Parts(rows, names);
        let context = new Context(parts, headers, trials, 100);
        context.run();
    }
    return reports.n;
}
export function main(): void {
    const rows = new Rows(1);
    const names = new Rows(2);
    let trials = new Rows(0);
    if (build(rows, names, trials) !== 1 || trials.n !== 102) {
        throw new Error("context");
    }
}
