import { fromBytes, join, slice, toBytes } from "common:text";
class Item { value: int32; constructor(value: int32) { this.value = value; } }
function sum(data: Slice<int32>): int32 { let total: int32 = 0; for (const item of data) total += item; return total; }
function fill(data: mut<Slice<int32>>, value: int32): void { for (let i: uint32 = 0; i < data.len(); i += 1) data[i] = value; }
function rest(data: Slice<int32>): borrow<Slice<int32>, data> { return data.slice(1); }
function raise(value: mut<int32>): void { value += 1; }
function total(data: Slice<uint8>): int32 { let result: int32 = 0; for (const item of data) result += int32(item); return result; }
function put(data: mut<Slice<uint8>>): void { data[0] = 9; }
function change(data: mut<Slice<Item>>): void { data[0].value += 1; data[data.len() - 1] = new Item(7); }
export function whole(): int32 { const row: int32[3] = [1, 2, 3]; let list: int32[] = [4, 5]; list.push(6); return sum(row) * 10000 + sum(list) * 100 + sum([7, 8]); }
export function parts(from: uint32, to: uint32): int32 { const list: int32[] = [1, 2, 4, 8]; return sum(list.slice(from, to)); }
export function open(from: uint32): int32 { const row: int32[4] = [1, 2, 4, 8]; return sum(row.slice(from)); }
export function inner(): int32 { const list: int32[] = [1, 2, 4, 8, 16]; return sum(rest(rest(list.slice(0, 4)))) * 100 + sum(list.slice(1).slice(1, 3)); }
export function filled(): string { let row: int32[4] = [1, 2, 3, 4]; fill(row.slice(1, 3), 7); let list: int32[] = [1, 2]; fill(list, 5); return `${row[0]}${row[1]}${row[2]}${row[3]}${list[0]}${list[1]}`; }
export function lent(): int32 { let list: int32[] = [1, 2, 3]; let part: mut<Slice<int32>> = list.slice(1); raise(part[1]); part[0] += 10; return list[1] * 10 + list[2]; }
export function bytes(): int32 { let list: uint8[] = [1, 2, 3]; list.push(4); put(list.slice(2)); let row: uint8[3] = [1, 2, 3]; put(row); return total(list) * 100 + total(row.slice(0, 2)); }
export function items(): int32 { let list: Item[] = []; list.push(new Item(1)); list.push(new Item(2)); list.push(new Item(3)); change(list.slice(0, 2)); return list[0].value * 100 + list[1].value * 10 + list[2].value; }
export function joined(): string { const list: string[] = ["a", "b", "c"]; return list.slice(1).join("-") + list.slice(0, 0).join("-") + list.join(""); }
export function decoded(from: uint32, to: uint32): string { const data = "aé😀".toBytes(); return fromBytes(data.slice(from, to)) ?? "broken"; }