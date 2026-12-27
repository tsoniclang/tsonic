class Box<T, N extends comptime<uint32>> {
    items: T[N];
    constructor(items: owned<T[N]>) { this.items = move(items); }
}
class Empty {
    field: Box<Empty, 0>;
    constructor() { this.field = new Box<Empty, 0>([]); }
}
export function run(): int32 {
    const empty = new Empty();
    const full = new Box<int32, 1>([7]);
    return int32(empty.field.items.slice(0).count) + full.items[0];
}