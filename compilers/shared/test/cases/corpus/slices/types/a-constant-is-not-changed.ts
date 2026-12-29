function clear(data: mut<Slice<int32>>): void { data[0] = 0; }
export function run(): void { const items: int32[] = [1]; clear(items); clear(items.slice(0)); }