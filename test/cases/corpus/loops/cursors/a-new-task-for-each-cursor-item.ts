import { operators } from "lang:arithmetic";
class Walk {
    values: borrow<int32[], values>;
    i: uint32;
    constructor(values: int32[]) { this.values = values; this.i = 0; }
    [operators.next](this: mut<Walk>): borrow<int32 | null, this.values> {
        if (this.i === this.values.len()) return null;
        const position = this.i;
        this.i += 1;
        return this.values[position];
    }
}
class Bag {
    items: int32[];
    constructor() { this.items = [2, 7]; }
    [operators.iterate](this: Bag): origins<Walk, this> { return new Walk(this.items); }
}
import { later } from "./turn";
async function total(items: owned<Bag>): Task<int32> { let sum: int32 = 0; for (const item of items) { await later(); sum += item; } return sum; }
export async function run(): Task<int32> { return await total(new Bag()); }
