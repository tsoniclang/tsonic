import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop release(this: mut<Token>): void { note(this.id); }
}
function fail(d: int32): int32 { return 1 / d; }
class Packet {
    a: Token;
    b: Token;
    constructor() { this.a = new Token(1); this.b = new Token(2); }
    @drop release(this: mut<Packet>): void { note(4); }
}
function replace(packet: owned<Packet>): Packet {
    const previous = move(packet.a);
    note(packet.b.id + 10);
    packet.a = new Token(3);
    return move(packet);
}
export function run(): void { const fresh = replace(new Packet()); note(fresh.a.id + 10); }
export function events(): int32[] { return notes(); }