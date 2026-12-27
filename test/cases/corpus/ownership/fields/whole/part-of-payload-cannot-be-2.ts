class One { n: int32; constructor() { this.n = 1; } }
class Cell { one: One; constructor() { this.one = new One(); } }
class Box { cell: Cell | null; constructor() { this.cell = new Cell(); } }
function run(box: owned<Box>): void { if (box.cell !== null) { const one = move(box.cell.one); } }
export function main(): void {}