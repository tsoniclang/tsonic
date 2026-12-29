class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { this.n = 0; } }
function* steps(): Sequence<int32> { try { yield 1; } finally { throw new Error("end"); } }
export function run(): void { const a = new Item(1); for (const x of steps()) { const y = x; } }