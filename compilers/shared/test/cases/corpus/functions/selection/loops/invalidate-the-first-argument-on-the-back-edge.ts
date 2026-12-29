class Cell {
    value: int32 | null;
    constructor(n: int32) { this.value = n; }
}
function step(value: int32, dst: mut<Cell>): void { dst.value = null; }
function step(value: int32 | null, dst: Cell): void {}
function probe(a: mut<Cell>, b: mut<Cell>, n: int32): void {
    if (a.value === null || b.value === null) return;
    for (let i: int32 = 0; i < n; i += 1) {
        step(a.value, b);
        step(b.value, a);
        a.value = null;
    }
}
export function run(n: int32): int32 {
    let a = new Cell(4);
    let b = new Cell(7);
    probe(a, b, n);
    return 10 * (a.value ?? 0) + (b.value ?? 0);
}