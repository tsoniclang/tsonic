import { notes, record, started } from "./boundary";
function* pending(): Sequence<int32> {
    try { yield 1; } finally { throw new Error("closed"); }
}
class Item implements Clone {
    id: int32;
    constructor(id: int32) { this.id = id; }
    [operators.clone](this: Item): Item { return new Item(this.id); }
    @drop end(this: mut<Item>): void {
        if (this.id > 0) {
            record(this.id);
            const t = started(pending());
        }
    }
}
function resize<T extends Clone>(xs: mut<T[]>, size: uint32, seed: T): void {
    xs.resize(size, seed);
}
function set<T>(xs: mut<T[]>, item: owned<T>): void {
    xs[0] = move(item);
}
function take(xs: mut<Item[]>): void {
    const last = xs.pop();
    record(7);
}
export function run(): int32[] {
    let xs: Item[] = [new Item(1), new Item(2), new Item(3)];
    const seed = new Item(0);
    resize<Item>(xs, 4, seed);
    try { resize<Item>(xs, 1, seed); }
    catch { if (xs.len() === 1) { record(4); } }
    try { set<Item>(xs, new Item(6)); }
    catch { if (xs[0].id === 6) { record(5); } }
    try { take(xs); }
    catch { if (xs.len() === 0) { record(8); } }
    return notes();
}
