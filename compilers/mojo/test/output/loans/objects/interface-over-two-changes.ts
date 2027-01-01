// An interface value, a method and a constructor give an object with two loans for change to a function.
class Rows {
    n: int32;
    constructor(n: int32) {
        this.n = n;
    }
}
interface Evidence {
    total(extra: int32): int32;
    shares(other: int32): boolean;
}
class BodyEvidence implements Evidence {
    left: mut<Rows, left>;
    right: mut<Rows, right>;
    sum: int32;
    constructor(left: mut<Rows>, right: mut<Rows>) {
        this.left = left;
        this.right = right;
        this.sum = 0;
        this.sum = this.base();
    }
    base(): int32 {
        return this.left.n + this.right.n;
    }
    total(extra: int32): int32 {
        return this.base() + extra;
    }
    shares(other: int32): boolean {
        return this.base() === other;
    }
    step(this: mut<BodyEvidence>): void {
        raise(this.left, this.right);
        this.sum = this.base();
    }
}
function raise(a: mut<Rows>, b: mut<Rows>): void {
    a.n += 1;
    b.n += 1;
}
class Subjects {
    readonly evidence: borrow<Evidence, evidence>;
    constructor(evidence: Evidence) {
        this.evidence = evidence;
    }
    ask(): boolean {
        return this.evidence.shares(5);
    }
}
function check(evidence: Evidence): boolean {
    const subjects = new Subjects(evidence);
    return subjects.ask() && evidence.total(1) === 6;
}
export function main(): void {
    let left = new Rows(1);
    let right = new Rows(2);
    let body = new BodyEvidence(left, right);
    body.step();
    if (!check(body) || body.sum !== 5) {
        throw new Error("evidence");
    }
}
