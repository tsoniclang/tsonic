class Cell { value: int32; constructor() { this.value = 0; } }
export function run(items: mut<Cell[]>): void { for (const item of items) item.value = 1; }