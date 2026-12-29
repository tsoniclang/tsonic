import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

interface Shape { area(): int32; }
class Tile implements Shape { area(): int32 { return 2; } }
function measure<N extends comptime<int32>>(x: Shape, f: (n: int32) => int32): int32 { return f(x.area()) + N; }
function* parts(): Sequence<int32> {
    const marker = new Item(8);
    try { yield measure<1>(new Tile(), n => n * 3); } finally { record(9); }
}
export function run(): int32[] {
    for (const n of parts()) record(n);
    return notes();
}
