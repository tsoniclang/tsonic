class Cell { value: int32 | null; constructor(value: int32 | null) { this.value = value; } }
function step(value: int32, dst: mut<Cell>): void { dst.value = null; }
function step(value: int32 | null, dst: Cell): void {}
function choose(a: mut<Cell>, b: mut<Cell>, n: uint32): void {
    if (a.value === null || b.value === null) return;
    for (let i: uint32 = 0; i < n; i += 1) { step(a.value, b); step(b.value, a); break; }
}
export function run(): int32 { let a = new Cell(1); let b = new Cell(2); choose(a, b, 3); return (a.value ?? 0) * 10 + (b.value ?? 0); }