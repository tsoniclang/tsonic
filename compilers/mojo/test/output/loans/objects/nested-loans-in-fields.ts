// A constructor stores a loan of an object that holds loans itself.
class Rows {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
class Headers {
    rows: mut<Rows, rows>;
    constructor(rows: mut<Rows>) {
        this.rows = rows;
    }
    add(this: mut<Headers>): void {
        this.rows.n += 1;
    }
}
class Reduction {
    headers: mut<Headers, headers>;
    readonly limit: borrow<Rows, limit>;
    constructor(headers: mut<Headers>, limit: Rows) {
        this.headers = headers;
        this.limit = limit;
    }
    run(this: mut<Reduction>): void {
        for (let i: int32 = 0; i < this.limit.n; i += 1) {
            this.headers.add();
        }
    }
}
class Report {
    readonly headers: borrow<Headers, headers>;
    constructor(headers: Headers) {
        this.headers = headers;
    }
    count(): int32 {
        return this.headers.rows.n;
    }
}
export function main(): void {
    let rows = new Rows(1);
    const limit = new Rows(4);
    let headers = new Headers(rows);
    {
        let reduction = new Reduction(headers, limit);
        reduction.run();
    }
    const report = new Report(headers);
    if (report.count() !== 5) {
        throw new Error("headers");
    }
}
