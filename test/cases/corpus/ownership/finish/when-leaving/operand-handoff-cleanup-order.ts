import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop release(this: mut<Token>): void { note(this.id); }
}
function fail(d: int32): int32 { return 1 / d; }
function make(id: int32, d: int32): Token {
    fail(d);
    note(id + 10);
    return new Token(id);
}
function consume(a: owned<Token>, b: owned<Token>, c: int32, d: int32): void {
    note(9);
    fail(d);
}
export function run(cut: int32): void {
    consume(make(1, cut), make(2, cut - 1), fail(cut - 2), cut - 3);
}
export function events(): int32[] { return notes(); }