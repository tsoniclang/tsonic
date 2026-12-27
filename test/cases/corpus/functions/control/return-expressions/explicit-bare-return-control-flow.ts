class Cell { value: int32; constructor(value: int32) { this.value = value; } }
function maybe(flag: boolean, dst: mut<Cell>): void {
    if (flag) { return; }
    dst.value = dst.value + 1;
}
export function run(flag: boolean): int32 {
    let cell = new Cell(0);
    maybe(flag, cell);
    return cell.value;
}