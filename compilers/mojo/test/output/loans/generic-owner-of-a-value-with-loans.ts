// A generic class owns a value that holds a loan, inside another generic class.
class Rows {
    readonly n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
class Endpoint {
    readonly rows: borrow<Rows, rows>;
    readonly extra: int32;
    constructor(rows: Rows, extra: int32) {
        this.rows = rows;
        this.extra = extra;
    }
    sum(): int32 {
        return this.rows.n + this.extra;
    }
}
class Block<C, T> {
    readonly counts: origins<C, counts>;
    readonly value: origins<T, value>;
    constructor(counts: owned<C>, value: owned<T>) {
        this.counts = move(counts);
        this.value = move(value);
    }
}
class Ticket<T> {
    readonly address: origins<Block<Rows, T>, value>;
    constructor(value: owned<T>) {
        const counts = new Rows(1);
        this.address = new Block<Rows, T>(move(counts), move(value));
    }
    read(): borrow<T, this> {
        return this.address.value;
    }
}
export function main(): void {
    const rows = new Rows(4);
    const ticket = new Ticket<Endpoint>(new Endpoint(rows, 3));
    const plain = new Ticket<string>("text");
    if (ticket.read().sum() !== 7 || plain.read() !== "text") {
        throw new Error("ticket");
    }
}
