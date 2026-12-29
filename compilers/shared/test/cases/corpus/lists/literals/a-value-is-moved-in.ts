class Item { n: int32; constructor(n: int32) { this.n = n; } }
export function run(a: owned<Item>, b: owned<Item>): void { const all: Item[] = [move(a), b]; }