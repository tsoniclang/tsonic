import { Arc } from "common:arc";
import { Mutex } from "common:mutex";
import { record as note, notes } from "./boundary";
class Mark {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Mark>): void { note(this.n); }
}
function read(mark: Mark): int32 { return mark.n; }
function make(n: int32): () => int32 { const mark = new Mark(n); return move((): int32 => read(mark)); }
class Bag<F> {
    items: Arc<Mutex<F[]>>;
    constructor(first: owned<F>) { this.items = new Arc<Mutex<F[]>>(new Mutex<F[]>([move(first)])); }
}
class Slot<F> {
    readonly slot: Mutex<Bag<F> | null>;
    constructor(value: owned<Bag<F> | null>) { this.slot = new Mutex<Bag<F> | null>(move(value)); }
}
export function run(present: boolean): int32[] {
    {
        const owner = new Slot<() => int32>(present ? new Bag<() => int32>(make(3)) : null);
        note(1);
    }
    note(5);
    return notes();
}