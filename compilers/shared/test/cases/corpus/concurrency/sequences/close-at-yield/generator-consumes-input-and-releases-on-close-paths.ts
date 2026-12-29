import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(n: int32) { this.id = n; }
    @drop dispose(this: mut<Token>): void { note(this.id); }
}
export function make(n: int32): Token { return new Token(n); }
export function end(owner: owned<Token>): void {}
export function* stream(t: owned<Token>, n: owned<int32>): Sequence<int32 | null> {
    note(1);
    const inner = new Token(2);
    try {
        yield t.id;
        yield null;
        yield 42 / n;
    } finally { note(3); }
}
export function unopened(): void { const pending = stream(make(5), 1); note(8); }
export function take(id: int32, divisor: int32, count: int32): string {
    let out = "";
    let taken: int32 = 0;
    for (const n of stream(make(id), divisor)) {
        if (n === null) out += "null,";
        else out += `${n},`;
        taken += 1;
        if (taken === count) break;
    }
    return out;
}
export function events(): int32[] { return notes(); }