import { operators } from "lang:arithmetic";
async function pause(): Task<void> {}
class A { n: int32; constructor(n: int32) { this.n = n; } }
class Walk {
    values: borrow<A[], values>;
    i: uint32;
    constructor(values: A[]) { this.values = values; this.i = 0; }
    [operators.next](this: mut<Walk>): borrow<A | null, this.values> {
        if (this.i === this.values.len()) return null;
        const position = this.i;
        this.i += 1;
        return this.values[position];
    }
}
class B {
    items: A[];
    constructor() { this.items = [new A(1)]; }
    [operators.iterate](this: B): origins<Walk, this> { return new Walk(this.items); }
}
export async function run(b: owned<B>): Task<int32> { let n: int32 = 0; for (const a of b) { n += a.n; await pause(); } return n; }
