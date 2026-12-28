import { operators } from "lang:arithmetic";
import { later } from "./turn";
async function pause(): Task<void> { await later(); }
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
    constructor() { this.items = [new A(1), new A(7)]; }
    [operators.iterate](this: B): origins<Walk, this> { return new Walk(this.items); }
}
async function total(b: owned<B>): Task<int32> { let n: int32 = 0; for (const a of b) { n += a.n; await pause(); } return n; }
export async function run(): Task<int32> { return await total(new B()); }
