export function run(items: mut<int32[]>): int32 { const seen: borrow<Slice<int32>> = items.slice(1); const one: borrow<int32> = seen[0]; items.push(3); return one; }
