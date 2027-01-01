// A method makes an object from the loans that its own object holds, and the constructor can fail.
class Reports {
    n: int32;
    constructor() {
        this.n = 0;
    }
}
class Decisions {
    readonly limit: borrow<Reports, limit>;
    reports: mut<Reports, reports>;
    constructor(limit: Reports, reports: mut<Reports>) {
        this.limit = limit;
        this.reports = reports;
    }
    add(this: mut<Decisions>, n: int32): void {
        this.reports.n += n;
    }
}
class UnionDecisions {
    on: mut<Decisions, on>;
    other: mut<Reports, other>;
    constructor(on: mut<Decisions>, other: mut<Reports>) {
        if (other.n === 100) {
            throw new Error("limit");
        }
        this.on = on;
        this.other = other;
    }
    run(this: mut<UnionDecisions>): void {
        this.on.add(2);
        this.other.n += 3;
    }
}
class Active {
    question: mut<Decisions, question>;
    reports: mut<Reports, reports>;
    constructor(question: mut<Decisions>, reports: mut<Reports>) {
        this.question = question;
        this.reports = reports;
    }
    answer(this: mut<Active>): void {
        let rule = new UnionDecisions(this.question, this.reports);
        rule.run();
        this.reports.n += 1;
    }
}
export function main(): void {
    const limit = new Reports();
    let first = new Reports();
    let second = new Reports();
    {
        let decisions = new Decisions(limit, first);
        let active = new Active(decisions, second);
        active.answer();
        active.answer();
    }
    if (first.n !== 4 || second.n !== 8) {
        throw new Error("answers");
    }
}
