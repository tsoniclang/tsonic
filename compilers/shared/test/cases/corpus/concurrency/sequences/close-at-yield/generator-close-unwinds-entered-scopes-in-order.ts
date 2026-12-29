import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(n: int32) { this.id = n; }
    @drop dispose(this: mut<Token>): void { note(this.id); }
}
export function make(n: int32): Token { return new Token(n); }
export function end(owner: owned<Token>): void {}
export function* rows(n: owned<int32>): Sequence<int32> {
    const outer = new Token(90);
    try {
        for (let i: int32 = 0; i < n; i += 1) {
            const inner = new Token(20 + i);
            try {
                note(i);
                yield i * i;
            } finally { note(10 + i); }
        }
    } finally { note(80); }
}
export function rowsRun(n: int32, stop: int32): int32[] {
    let out: int32[] = [];
    const sequence = rows(n);
    if (n > 0 && stop === 0) return move(out);
    let count: int32 = 0;
    for (const value of move(sequence)) {
        out.push(value);
        count += 1;
        if (stop < n && count === stop) break;
    }
    return move(out);
}
export function events(): int32[] { return notes(); }