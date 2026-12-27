function fill(data: mut<Slice<int32>>): void { data[0] = 5; }
export function run(): int32 { let items: int32[] = [1, 2]; fill(items.slice(1, items.count)); return items[1]; }