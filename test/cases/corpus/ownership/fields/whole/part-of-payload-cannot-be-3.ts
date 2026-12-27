class One { n: int32; constructor() { this.n = 1; } }
class Cell { one: One; constructor() { this.one = new One(); } }
class Box { cell: Cell | null; constructor() { this.cell = new Cell(); } }
function run(input: owned<Box>): void { let box = move(input); if (box.cell !== null) { const one = move(box.cell.one); box.cell.one = new One(); } }
export function main(): void {}