import { operators } from "lang:arithmetic";
class Walk<T> {
    values: borrow<T[], values>;
    i: uint32;
    constructor(values: T[]) { this.values = values; this.i = 0; }
    [operators.next](this: mut<Walk<T>>): borrow<T | null, this.values> {
        if (this.i === this.values.len()) return null;
        const position = this.i;
        this.i += 1;
        return this.values[position];
    }
}
class Row<T> {
    items: T[];
    constructor(items: owned<T[]>) { this.items = move(items); }
    [operators.iterate](this: Row<T>): origins<Walk<T>, this> { return new Walk<T>(this.items); }
}
export function run(): string { const row = new Row<string>(["a", "b"]); let last = ""; for (const item of row) last = item; return last; }
