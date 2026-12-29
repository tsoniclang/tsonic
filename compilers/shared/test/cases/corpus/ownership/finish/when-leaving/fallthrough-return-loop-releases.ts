import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop release(this: mut<Token>): void { note(this.id); }
}
function fail(d: int32): int32 { return 1 / d; }
export function scopes(stop: boolean): void {
    const outer = new Token(1);
    {
        const inner = new Token(2);
        if (stop) return;
    }
    note(3);
}
export function loop(): void {
    const outer = new Token(0);
    for (let i: int32 = 1; i < 5; i += 1) {
        const local = new Token(i);
        if (i === 1) continue;
        if (i === 3) break;
        note(4);
    }
    note(5);
}
export function overwrite(transfer: boolean): void {
    let first = new Token(1);
    first = new Token(2);
    if (transfer) take(move(first));
    note(3);
}
function take(token: owned<Token>): void { note(4); }
export function events(): int32[] { return notes(); }