class Item { constructor() {} @finish end(this: owned<Item>): void {} }
export function run(items: Indexed<int32>): void { const item = new Item(); for (const x of items) {} move(item).end(); }