class Bad { @drop end(this: mut<Bad>): void { throw new Error("drop"); } }
class Item {
    n: int32;
    constructor() { this.n = 7; }
    @drop end(this: mut<Item>): void {}
}
function read(item: Item): int32 { return item.n; }
function make(): () => int32 {
    const item = new Item();
    return move((): int32 => read(item));
}
export function run(): void { const value = comptime(({ err: new Bad(), v: [make()] }).v); }