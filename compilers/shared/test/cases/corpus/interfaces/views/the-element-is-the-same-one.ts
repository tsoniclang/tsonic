class Item { value: int32; constructor(value: int32) { this.value = value; } }
function at(items: Slice<Item>, position: uint32): borrow<Item, items> { return items[position]; }
export function run(): int32 { let items: Item[] = [new Item(1), new Item(2)]; { const seen: borrow<Slice<Item>> = items.slice(0); if (seen[1].value !== items[1].value) return 0; } items[1].value = 5; return at(items, 1).value * 10 + at([new Item(3), new Item(4)], 0).value; }
