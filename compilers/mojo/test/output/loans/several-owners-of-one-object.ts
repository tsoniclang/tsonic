// The object takes loans from an optional, from a record with its own loan and from a plain local.
class Rows {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
class Kernels {
    readonly n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
class Context {
    readonly rows: borrow<Rows, rows>;
    constructor(rows: Rows) {
        this.rows = rows;
    }
}
class Uses {
    readonly context: borrow<Context, context>;
    readonly kernels: borrow<Kernels, kernels>;
    constructor(context: Context, kernels: Kernels) {
        this.context = context;
        this.kernels = kernels;
    }
    sum(): int32 {
        return this.context.rows.n + this.kernels.n;
    }
}
class Resolver {
    readonly tree: borrow<Rows, tree>;
    readonly links: borrow<Kernels, links>;
    declared: mut<Rows, declared>;
    reports: mut<Rows, reports>;
    constructor(tree: Rows, declared: mut<Rows>, links: Kernels, reports: mut<Rows>) {
        this.tree = tree;
        this.declared = declared;
        this.links = links;
        this.reports = reports;
    }
    run(this: mut<Resolver>): void {
        this.declared.n += this.tree.n;
        this.reports.n += this.links.n;
    }
}
class Names {
    sum: int32;
    constructor(tree: Rows, declared: mut<Rows>, links: Kernels, reports: mut<Rows>) {
        let resolver = new Resolver(tree, declared, links, reports);
        resolver.run();
        this.sum = tree.n;
    }
}
class Outer {
    declared: mut<Rows, declared>;
    reports: mut<Rows, reports>;
    constructor(tree: Rows, declared: mut<Rows>, links: Kernels, reports: mut<Rows>) {
        let resolver = new Resolver(tree, declared, links, reports);
        resolver.run();
        this.declared = declared;
        this.reports = reports;
    }
}
function uses(context: Context, kernels: Kernels): int32 {
    const uses = new Uses(context, kernels);
    return uses.sum();
}
function resolve(symbols: Kernels | null, tree: Rows): int32 {
    if (symbols === null) {
        return 0;
    }
    let declared = new Rows(1);
    let reports = new Rows(1);
    let resolver = new Resolver(tree, declared, symbols, reports);
    resolver.run();
    const names = new Names(tree, declared, symbols, reports);
    {
        let outer = new Outer(tree, declared, symbols, reports);
        outer.reports.n += 1;
    }
    return declared.n * 100 + reports.n + names.sum;
}
export function main(): void {
    const rows = new Rows(2);
    const context = new Context(rows);
    if (uses(context, new Kernels(5)) !== 7 || resolve(new Kernels(3), rows) !== 713) {
        throw new Error("owners");
    }
}
