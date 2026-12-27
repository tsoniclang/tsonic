export class Row implements Indexed<int32> { items: int32[]; constructor() { this.items = [1, 2]; } count(): uint32 { return this.items.count; } at(position: uint32): borrow<int32, this> { return this.items[position]; } }
export function sum(items: Indexed<int32>): int32 { let all: int32 = 0; for (const item of items) all = all * 10 + item; return all; }
function known(): int32 { const items: int32[] = [3, 4]; return sum(items) * 100 + sum(new Row()); }
export const both: int32 = known();
export function run(): int32 { const items: int32[] = [5]; return sum(items) + both; }