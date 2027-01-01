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
class Occurrences {
    readonly source: borrow<Count, source>;
    readonly change: borrow<Special | Renumber, change>;
    constructor(source: Count, change: Special | Renumber) {
        this.source = source;
        this.change = change;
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
}
