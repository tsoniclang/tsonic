class Item { @drop end(this: mut<Item>): void {} }
export function run(items: mut<Item[]>): int32 { try { items.clear(); return 1; } catch (e) {} }