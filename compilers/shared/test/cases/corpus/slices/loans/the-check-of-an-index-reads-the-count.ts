function swap(a: mut<int32>, b: mut<int32>): void { const old = a; a = b; b = old; }
function turn(data: mut<Slice<int32>>): void { swap(data[0], data[1]); }
export function run(): int32 { let items: int32[] = [1, 2]; turn(items); return items[0]; }