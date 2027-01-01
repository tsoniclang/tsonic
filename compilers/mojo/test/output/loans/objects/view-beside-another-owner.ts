// An object keeps the view of a union and a loan of a second owner, so that both get the joined origin.
class Count {
    n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
class Special {
    readonly base: borrow<Count, base>;
    constructor(base: Count) {
        this.base = base;
    }
}
class Renumber {
    readonly base: borrow<Count, base>;
    private first: mut<Count, first>;
    private second: mut<Count, second>;
    constructor(base: Count, first: mut<Count>, second: mut<Count>) {
        this.base = base;
        this.first = first;
        this.second = second;
    }
    sum(): uint32 {
        return this.first.n + this.second.n;
    }
}
class Plan {
    readonly n: uint32;
    constructor(change: Special | Renumber) {
        this.n = is<Renumber>(change) ? 2 : 1;
    }
}
function kind(change: Special | Renumber): uint32 {
    return is<Renumber>(change) ? 2 : 1;
}
class Occurrences {
    readonly source: borrow<Count, source>;
    readonly change: borrow<Special | Renumber, change>;
    readonly plan: Plan;
    readonly kind: uint32;
    constructor(source: Count, change: Special | Renumber) {
        this.source = source;
        this.change = change;
        this.plan = new Plan(change);
        this.kind = kind(change);
    }
    value(): uint32 {
        const change: borrow<Special | Renumber> = this.change;
        return this.source.n + (is<Renumber>(change) ? change.sum() : change.base.n);
    }
}
export function main(): void {
    const body = new Count(10);
    const base = new Count(5);
    let first = new Count(1);
    let second = new Count(2);
    const numbers = new Renumber(base, first, second);
    const ids = new Occurrences(body, numbers);
    const special = new Special(base);
    const others = new Occurrences(body, special);
    if (ids.value() !== 13 || others.value() !== 15) {
        throw new Error("value");
    }
    if (ids.plan.n + ids.kind !== 4 || others.plan.n + others.kind !== 2) {
        throw new Error("kind");
    }
}
