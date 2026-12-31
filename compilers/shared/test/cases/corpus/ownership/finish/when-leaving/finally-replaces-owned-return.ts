import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop release(this: mut<Token>): void { note(this.id); }
}
function fail(d: int32): int32 { return 1 / d; }
function choose(mode: int32): Token {
    try {
        try {
            return new Token(1);
        } finally {
            note(3);
            if (mode === 1) throw new Error("replace");
            if (mode === 2) fail(0);
        }
    } catch (e) {
        if (mode === 1) return new Token(2);
        throw move(e);
    }
}
export function run(mode: int32): int32 {
    const selected = choose(mode);
    note(4);
    return selected.id;
}
export function events(): int32[] { return notes(); }