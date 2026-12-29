class Item { n: int32; constructor(n: int32) { this.n = n; } }
export function run(a: owned<Item>, b: owned<Item>): int32 { const all = [move(a), move(b)]; return all[1].n; }