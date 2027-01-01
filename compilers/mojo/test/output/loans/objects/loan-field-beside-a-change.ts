// An object reads through the loan in one field while a call changes another field.
class Count {
    n: uint32;
    constructor(n: uint32) {
        this.n = n;
    }
}
class Walk {
    private readonly names: borrow<Count, names>;
    private readonly inputs: borrow<Count, inputs>;
    constructor(names: Count, inputs: Count) {
        this.names = names;
        this.inputs = inputs;
    }
    follow(work: mut<uint32[]>): uint32 {
        work.push(this.names.n + this.inputs.n);
        return work[0];
    }
}
class Order {
    private work: uint32[];
    private inputs: mut<Count, inputs>;
    constructor(inputs: mut<Count>) {
        this.work = [];
        this.inputs = inputs;
    }
    step(this: mut<Order>, names: Count): uint32 {
        this.inputs.n += 1;
        const walk = new Walk(names, this.inputs);
        return walk.follow(this.work);
    }
}
export function main(): void {
    const names = new Count(4);
    let inputs = new Count(2);
    let order = new Order(inputs);
    if (order.step(names) !== 7) {
        throw new Error("step");
    }
}
