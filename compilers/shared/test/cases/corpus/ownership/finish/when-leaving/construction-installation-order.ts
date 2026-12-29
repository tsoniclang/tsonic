import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop release(this: mut<Token>): void { note(this.id); }
}
function fail(d: int32): int32 { return 1 / d; }
function build(id: int32, d: int32): Token { fail(d); return new Token(id); }
class Packet {
    a: Token;
    b: Token;
    constructor(cut: int32) {
        this.b = build(2, cut);
        this.a = build(1, cut - 1);
        fail(cut - 2);
    }
    @drop release(this: mut<Packet>): void { note(3); }
}
export function run(cut: int32): void { const packet = new Packet(cut); note(4); }
export function events(): int32[] { return notes(); }