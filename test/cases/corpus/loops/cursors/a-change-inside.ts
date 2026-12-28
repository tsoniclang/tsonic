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
    constructor() { this.items = [1]; }
    [operators.iterate](this: Bag): origins<Walk, this> { return new Walk(this.items); }
}
export function run(): void { let bag = new Bag(); for (const item of bag) bag.items.push(1); }
