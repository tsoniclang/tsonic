// An absent record with loans is passed to an input whose loans the call would otherwise give.
class Count {
    n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
class Facts {
    readonly count: borrow<Count, count>;
    work: mut<Count, work>;
    constructor(count: Count, work: mut<Count>) {
        this.count = count;
        this.work = work;
    }
}
interface Duties {
    replay(facts: Facts | null, count: Count | null): uint32;
}
class Sum implements Duties {
    readonly start: uint32;
    constructor(start: uint32) {
        this.start = start;
    }
    replay(facts: Facts | null, count: Count | null): uint32 {
        return this.start + (facts === null ? 0 : facts.count.n + facts.work.n) + (count === null ? 0 : count.n);
    }
}
function validate(duties: Duties, closed: Facts, narrow: boolean, count: Count): uint32 {
    if (!narrow) {
        return duties.replay(null, null);
    }
    return duties.replay(count.n === 5 ? closed : null, count);
}
export function main(): void {
    const one = new Count(5);
    let two = new Count(7);
    const facts = new Facts(one, two);
    const sum = new Sum(1);
    if (validate(sum, facts, false, one) !== 1 || validate(sum, facts, true, one) !== 18) {
        throw new Error("absent");
    }
}
