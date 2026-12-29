import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop release(this: mut<Token>): void { note(this.id); }
}
function fail(d: int32): int32 { return 1 / d; }
class Receiver {
    @drop release(this: mut<Receiver>): void { note(1); }
    accept(this: owned<Receiver>, arg: owned<Token>, n: int32, d: int32): void { note(3); fail(d); }
}
function receiver(d: int32): Receiver { fail(d); return new Receiver(); }
export function run(cut: int32): void {
    receiver(cut).accept(new Token(2), fail(cut - 1), cut - 2);
}
export function events(): int32[] { return notes(); }