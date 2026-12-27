import { keep, callKept } from "./boundary";
class Cell { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function save(cell: owned<Shared<Cell>>): void {
    keep(move((): int32 => {
        const n = cell.value.n.load();
        if (n < 0) throw new Error("callback");
        return n;
    }));
}
export function run(n: int32): int32 {
    let weak: Weak<Cell>;
    {
        const cell = new Shared<Cell>(new Cell());
        weak = cell.weak();
        save(copy(cell));
        cell.value.n.store(n);
    }
    if (weak.upgrade() === null) return -1;
    let result: int32;
    try { result = callKept(); } catch { result = -2; }
    return weak.upgrade() === null ? result : -3;
}