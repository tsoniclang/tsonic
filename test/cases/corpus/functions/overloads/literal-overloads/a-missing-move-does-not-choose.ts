class Item { n: int32; constructor(n: int32) { this.n = n; } }
function show(xs: Item[]): int32 { return 1; }
function show(xs: string): int32 { return 2; }
export function run(): int32 { const a = new Item(1); return show([a]); }