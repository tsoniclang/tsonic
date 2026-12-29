import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
function* values(read: owned<() => int32>): Sequence<int32> { yield read(); }
class Cell { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(1); } }
export function run(): int32 {
    const cell = new Arc<Cell>(new Cell());
    const held = cell.clone();
    const seq = values(move(() => held.value.n.load()));
    cell.value.n.store(9);
    for (const item of move(seq)) return item;
    return 0;
}