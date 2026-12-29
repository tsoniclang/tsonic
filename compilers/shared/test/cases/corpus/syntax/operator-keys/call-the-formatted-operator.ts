class Cell {
    value: int32;
    constructor(n: int32) { this.value = n; }
    static [ /* before */ operators /* gap */ . /* dot */ add](left: Cell, right: uint8): int32 {
        return left.value - int32(right);
    }
}
export function run(): int32 { return new Cell(8) + 3; }