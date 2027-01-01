// An interface value over objects with two loans for change. One of its readers goes into an optional input.
class Count {
    n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
interface Facts {
    truth(id: uint32): uint32;
}
class Checking implements Facts {
    private readonly base: borrow<Count, base>;
    private first: mut<Count, first>;
    private second: mut<Count, second>;
    constructor(base: Count, first: mut<Count>, second: mut<Count>) {
        this.base = base;
        this.first = first;
        this.second = second;
    }
    truth(id: uint32): uint32 {
        return this.base.n + this.first.n + this.second.n + id;
    }
}
class Closed implements Facts {
    private readonly base: borrow<Count, base>;
    constructor(base: Count) {
        this.base = base;
    }
    truth(id: uint32): uint32 {
        return this.base.n * id;
    }
}
class Duties {
    readonly start: uint32;
    constructor(start: uint32) {
        this.start = start;
    }
    replay(facts: Facts | null): uint32 {
        return this.start + (facts === null ? 0 : facts.truth(2));
    }
}
function validate(duties: Duties, closed: Facts, narrow: boolean): uint32 {
    return duties.replay(narrow ? closed : null);
}
export function main(): void {
    const base = new Count(5);
    let first = new Count(1);
    let second = new Count(2);
    const duties = new Duties(1);
    const closed = new Closed(base);
    if (validate(duties, closed, true) !== 11 || validate(duties, closed, false) !== 1) {
        throw new Error("closed");
    }
    const checking = new Checking(base, first, second);
    if (validate(duties, checking, true) !== 11 || checking.truth(1) !== 9) {
        throw new Error("checking");
    }
}
