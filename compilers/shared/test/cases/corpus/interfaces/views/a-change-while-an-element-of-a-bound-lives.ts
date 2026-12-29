function first<T>(items: Slice<T>): borrow<T, items> { return items[0]; }
export function run(items: mut<int32[]>): int32 { const one: borrow<int32> = first(items); items.push(3); return one; }
