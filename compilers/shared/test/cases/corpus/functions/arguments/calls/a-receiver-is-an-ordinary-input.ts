type Row = { items: int32[], step: int32 };
function add(this: mut<Row>, first: int32, extra: int32[]): uint32 {
    this.items.push(first * this.step);
    for (const item of extra) { this.items.push(item); }
    return this.items.len();
}
function sum(this: int32[], start: uint32, more: int32[]): int32 {
    let total: int32 = 0;
    for (let i = start; i < this.len(); i += 1) { total += this[i]; }
    for (const item of more) { total += item; }
    return total;
}
export function run(): int32 {
    let row: Row = { items: [1], step: 10 };
    const count = add(row, 2, [3, 4]);
    const plain = sum(row.items, 1, [100]);
    const method = row.items.sum(3, [200]);
    return count === 4 ? plain * 1000 + method : 0;
}
