// A copied record with loans goes into an optional variable and into an optional input. One of them gets null.
import { Copy } from "lang:capabilities";
class Count {
    readonly n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
class Facts implements Copy {
    readonly count: borrow<Count, count>;
    readonly more: borrow<Count | null, more>;
    constructor(count: Count, more: Count | null) {
        this.count = count;
        this.more = more;
    }
}
class Duties {
    readonly start: uint32;
    constructor(start: uint32) {
        this.start = start;
    }
    replay(facts: Facts | null, count: Count | null): uint32 {
        return this.start + (facts === null ? 0 : facts.count.n) + (count === null ? 0 : count.n);
    }
}
function validate(duties: Duties, closed: Facts, narrow: boolean): uint32 {
    if (!narrow) {
        return duties.replay(null, null);
    }
    const facts = narrow ? closed : null;
    return duties.replay(facts, closed.more) + duties.replay(closed, null);
}
export function main(): void {
    const one = new Count(5);
    const two = new Count(7);
    const facts = new Facts(one, two);
    const duties = new Duties(1);
    if (validate(duties, facts, false) !== 1 || validate(duties, facts, true) !== 19) {
        throw new Error("copied");
    }
}
