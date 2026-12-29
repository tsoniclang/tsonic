interface Sink { take(this: owned<this>): int32; }
class Item implements Sink { n: int32; constructor(n: int32) { this.n = n; } take(this: owned<Item>): int32 { return this.n; } }
export function consume(s: owned<Sink>): int32 { return move(s).take(); }
export function run(x: int32): int32 { return consume(new Item(x)); }