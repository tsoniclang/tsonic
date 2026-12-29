class Cell { value: int32|null; constructor(value: int32|null) { this.value = value; } }
function step(value: int32, dst: mut<Cell>): void { dst.value = null; }
function step(value: int32|null, dst: mut<Cell>): void {}
function drive(a: mut<Cell>, b: mut<Cell>, n: uint32, flag: boolean): void {
    if (a.value === null || b.value === null) { return; }
    for (let i: uint32 = 0; i < n; i += 1) {
        step(a.value, b);
        if (flag) { return; }
        step(b.value, a);
        break;
    }
}
export function run(flag: boolean): int32 {
    let a = new Cell(1);
    let b = new Cell(2);
    drive(a, b, 1, flag);
    if (flag) {
        if (b.value === null && a.value !== null) { return 7; }
        return 3;
    }
    if (b.value === null && a.value !== null) { return 8; }
    return 4;
}