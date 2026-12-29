import { Mutex } from "common:mutex";
import { record as note, notes } from "./boundary";
class Mark {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Mark>): void { note(this.n); }
}
function read(mark: Mark): int32 { return mark.n; }
function make(n: int32): () => int32 { const mark = new Mark(n); return move((): int32 => read(mark)); }
class SetOf<F> {
    readonly pair: Mutex<Mutex<F[][]>>;
    constructor(f: owned<F>, g: owned<F>) { this.pair = new Mutex<Mutex<F[][]>>(new Mutex<F[][]>([[move(f)], [move(g)]])); }
}
export function run(): int32[] {
    { const pair = new SetOf<() => int32>(make(1), make(2)); note(3); }
    return notes();
}