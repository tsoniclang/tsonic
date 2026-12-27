class Item { constructor() {} @drop end(this: mut<Item>): void { helper(); } }
function helper() { return 4; }
function make() { const item = new Item(); return 5; }
const size: uint32 = uint32(make());
export function run(): uint32 { const xs = new int32[size](); return xs.slice(0).count; }