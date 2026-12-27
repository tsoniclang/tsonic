export class Row implements Indexed<int32> { items: int32[]; constructor() { this.items = []; } count(): uint32 { return 0; } at(position: uint32): borrow<int32, this> { return this.items[position]; } }
export function sum(items: Indexed<int32>): int32 { return 0; }
export const both: int32 = 3412;
export function run(): int32 { return 0; }