class Cell { value: int32; constructor() { this.value = 0; } }
function take(cell: owned<Cell>): void {}
export function run(items: Cell[]): void { for (const item of items) take(move(item)); }