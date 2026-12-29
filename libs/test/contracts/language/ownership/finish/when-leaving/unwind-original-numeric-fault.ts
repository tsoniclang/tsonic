import { add } from "common:checked";
import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop release(this: mut<Token>): void { note(this.id); }
}
function fail(d: int32): int32 { return 1 / d; }
export function unwind(n: int32): int32 {
    const outer = new Token(1);
    try {
        const middle = new Token(2);
        try {
            const inner = new Token(3);
            return add(n, 1);
        } finally { note(4); }
    } catch (fault) {
        note(5);
        throw move(fault);
    } finally { note(6); }
}
export function events(): int32[] { return notes(); }