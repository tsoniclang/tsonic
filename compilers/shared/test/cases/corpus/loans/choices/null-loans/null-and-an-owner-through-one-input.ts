class Item { n: int32; constructor(n: int32) { this.n = n; } }
function read(x: Item | null): int32 { return x === null ? 1 : x.n; }
function make(there: boolean): Item | null { return there ? new Item(4) : null; }
export function run(): int32 {
    const held = make(true);
    const none: Item | null = null;
    return read(null) + read(none) * 10 + read(new Item(3)) * 100 + read(held) * 1000 + read(held) * 10000;
}
