class Item { n: int32; constructor(n: int32) { this.n = n; } }
class Packet {
    item: Item;
    other: Item;
    constructor() { this.item = new Item(5); this.other = new Item(7); }
}
function restore(packet: owned<Packet>): Packet {
    const taken = move(packet.item);
    packet.other.n += 1;
    packet.item = move(taken);
    return move(packet);
}
export function run(): int32 {
    const result = restore(new Packet());
    return 10 * result.item.n + result.other.n;
}