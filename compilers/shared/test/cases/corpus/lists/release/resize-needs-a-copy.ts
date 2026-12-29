class Item { constructor() {} @drop close(this: mut<Item>): void {} }
export function run(): void { let all: Item[] = []; all.resize(1, new Item()); }