function* values(read: owned<() => int32>): Sequence<int32> { yield read(); }
class Cell { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(1); } }
export function run(): int32 {
    const cell = new Shared<Cell>(new Cell());
    const held = copy(cell);
    const seq = values(move(() => held.value.n.load()));
    cell.value.n.store(9);
    for (const item of move(seq)) return item;
    return 0;
}