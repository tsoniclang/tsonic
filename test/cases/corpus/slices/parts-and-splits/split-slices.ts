class Item { value: int32; constructor(value: int32) { this.value = value; } }
class Bag { list: int32[]; calls: int32; constructor() { this.list = [1, 2, 3, 4]; this.calls = 0; } items(this: mut<Bag>): mut<int32[], this> { this.calls += 1; return this.list; } }
function sum(data: Slice<int32>): int32 { let total: int32 = 0; for (const item of data) total = total * 10 + item; return total; }
function step(value: mut<int32>): uint32 { value += 1; return 1; }
function turn(list: mut<int32[]>, at: uint32): void { let [low, high]: mut<Slice<int32>> = list.split(at); low[0] = high[0]; high[0] = 9; }
function replaced(list: mut<int32[]>): int32 { list = [5, 6, 7]; turn(list, 1); return sum(list); }
export function array(at: uint32): int32 { const row: int32[4] = [1, 2, 3, 4]; const [low, high] = row.split(at); return sum(low) * 100000 + sum(high); }
export function list(): int32 { let row: int32[] = [1, 2, 3]; turn(row, 2); return sum(row) * 1000 + replaced(row); }
export function inner(): int32 { let row: int32[] = [1, 2, 3, 4, 5]; let [low, high]: mut<Slice<int32>> = row.slice(1).split(2); let [mid, end]: mut<Slice<int32>> = high.split(1); end[0] = mid[0]; mid[0] = low[1]; low[1] = end[0]; return sum(row); }
export function bytes(): int32 { let row: uint8[] = [1, 2, 3]; row.push(4); let [low, high]: mut<Slice<uint8>> = row.split(3); high[0] = low[2]; low[2] = 200; const count = int32(high.len()); return int32(row[2]) * 10 + int32(row[3]) + count; }
export function items(): int32 { let row: Item[] = [new Item(1), new Item(2)]; let [low, high]: mut<Slice<Item>> = row.split(1); low[0].value = 5; high[0] = new Item(low[0].value + 1); return row[0].value * 10 + row[1].value; }
export function once(): int32 { let bag = new Bag(); let [low, high]: mut<Slice<int32>> = bag.items().split(2); low[0] = high[1]; return bag.calls * 10000 + sum(bag.list); }
export function halves(): int32 { let row: int32[] = [1, 2, 3]; const [, high] = row.split(step(row[0])); const [low] = row.split(2); return sum(high) * 100 + sum(low); }
export function known(): int32 { const row: int32[3] = [1, 2, 3]; const [low, high] = row.split(1); return sum(low) + sum(high); }