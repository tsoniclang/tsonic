interface I { get(): int32; }
class Item implements I { get(): int32 { return 3; } }
class Box {
    item: I;
    constructor(item: owned<I>) { this.item = move(item); }
}
export function run(): void { const value = comptime(new Box(new Item()).item); }