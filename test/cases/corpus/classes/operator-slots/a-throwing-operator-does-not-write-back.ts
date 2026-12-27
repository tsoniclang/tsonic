class Cell {
    value: int32;
    constructor(value: int32) { this.value = value; }
    static [operators.add](a: Cell, b: uint8): never { throw new Error("stop"); }
}
export function run(): int32 {
    let cell = new Cell(9);
    try { cell += 1; }
    catch (error) { if (error.message === "stop") return cell.value; }
    return 0;
}