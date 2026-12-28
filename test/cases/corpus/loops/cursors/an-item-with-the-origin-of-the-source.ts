import { operators } from "lang:arithmetic";
class Walk {
    values: borrow<string[], values>;
    i: uint32;
    constructor(values: string[]) { this.values = values; this.i = 0; }
    [operators.next](this: mut<Walk>): borrow<string | null, this.values> {
        if (this.i === this.values.len()) return null;
        const position = this.i;
        this.i += 1;
        return this.values[position];
    }
}
interface Rows { [operators.iterate](): origins<Walk, this>; }
export function run<S extends Rows>(items: S): borrow<string, items> {
    for (const item of items) { if (item !== "") return item; }
    throw new Error("empty");
}
