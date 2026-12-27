class Item { k: int32; constructor(k: int32) { this.k = k; } }
export function run(): int32 { let a = new Item(1); let b = new Item(2); [a, b] = [move(b), move(a)]; return a.k * 10 + b.k; }