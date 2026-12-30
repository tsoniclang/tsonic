// Generated shapes 218 and 221
import { record, notes, started } from "./boundary";

function* pending(n: owned<int32>): Sequence<int32> {
    try { yield n; }
    finally { record(n); throw new Error("close"); }
}

class Item {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Item>): void { record(this.n); }
}

function* one(a: owned<Sequence<int32>>): Sequence<int32> { yield 1; }
function moveAfter(a: owned<Sequence<int32>>, b: owned<Item>, kept: mut<Item[]>): void {
    try {
        for (const i of one(move(a))) { record(i); }
        kept.push(move(b));
    } finally { record(9); }
}
export function run(): int32[] {
    let kept: Item[] = [];
    try { moveAfter(started(pending(6)), new Item(7), kept); }
    catch { record(90); }
    return notes();
}
