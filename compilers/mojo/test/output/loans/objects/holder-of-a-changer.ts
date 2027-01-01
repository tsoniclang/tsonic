// An object holds a changing loan of an object that holds changing loans itself. Both are also only read.
class Types {
    count: uint32;
    constructor() {
        this.count = 1;
    }
}
class Headers {
    table: mut<Types, table>;
    names: mut<Types, names>;
    constructor(table: mut<Types>, names: mut<Types>) {
        this.table = table;
        this.names = names;
    }
    total(): uint32 {
        return this.table.count + this.names.count;
    }
}
function types(headers: Headers): borrow<Types, headers> {
    return headers.table;
}
class Positions {
    headers: mut<Headers, headers>;
    reports: mut<Types, reports>;
    constructor(headers: mut<Headers>, reports: mut<Types>) {
        this.headers = headers;
        this.reports = reports;
    }
    own(): uint32 {
        const table: borrow<Types> = types(this.headers);
        return table.count + this.headers.total();
    }
    more(this: mut<Positions>): void {
        this.headers.table.count += types(this.headers).count;
        this.reports.count += 1;
    }
}
function descend(at: Positions): uint32 {
    const table: borrow<Types> = types(at.headers);
    return table.count + at.headers.total() + at.own();
}
class Facts {
    readonly headers: borrow<Headers, headers>;
    readonly demand: borrow<Types, demand>;
    constructor(headers: Headers, demand: Types) {
        this.headers = headers;
        this.demand = demand;
    }
}
function search(headers: Headers, demand: Types): uint32 {
    const facts = new Facts(headers, demand);
    return facts.headers.total() + facts.demand.count;
}
function warn(at: Positions, table: Types): uint32 {
    return at.reports.count + table.count;
}
function rules(headers: Headers): borrow<Types, headers> {
    return headers.names;
}
function external(at: Positions): uint32 {
    const found: borrow<Types> = rules(at.headers);
    return warn(at, found);
}
export function main(): void {
    let table = new Types();
    let names = new Types();
    let reports = new Types();
    let headers = new Headers(table, names);
    if (search(headers, reports) !== 3) {
        throw new Error("search");
    }
    let at = new Positions(headers, reports);
    at.more();
    if (descend(at) !== 2 + 3 + 2 + 3) {
        throw new Error("descend");
    }
    if (external(at) !== 3) {
        throw new Error("external");
    }
}
