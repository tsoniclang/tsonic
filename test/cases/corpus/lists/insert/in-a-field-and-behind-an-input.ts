class Box { items: int32[]; constructor() { this.items = [3]; } first(this: mut<Box>, n: int32): void { this.items.insert(0, n); } }
function put(l: mut<int32[]>, n: int32): void { l.insert(1, n); }
export function run(): int32 { let b = new Box(); b.first(1); put(b.items, 2); return b.items[0] * 100 + b.items[1] * 10 + b.items[2]; }