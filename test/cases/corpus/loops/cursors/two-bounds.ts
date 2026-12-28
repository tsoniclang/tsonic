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
interface Rows { [operators.iterate](): origins<Walk, this>; }
interface More { [operators.iterate](): origins<Walk, this>; }
export function run<S extends Rows & More>(items: S): void { for (const item of items) {} }
