import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(n: int32) { this.id = n; }
    @drop dispose(this: mut<Token>): void { note(this.id); }
}
async function step(n: owned<int32>): Task<int32> { return n; }
export function* leaves(): Sequence<int32> {
    let n: int32 = 0;
    while (n < 3) {
        n += 1;
        const token = new Token(n);
        try { yield n; } finally { note(10 + n); if (n === 2) { throw new Error("stop"); } }
    }
    note(99);
}
export function* nested(): Sequence<int32> {
    const outer = new Token(1);
    try {
        yield 1;
        const inner = new Token(2);
        try { yield 2; } finally { note(12); }
        yield 3;
    } finally { note(11); }
}

export function takeLeaves(count: uint32): int32[] {
    const seq = leaves();
    if (count === 0) return [];
    let seen: int32[] = [];
    try {
        for (const n of move(seq)) {
            seen.push(n);
            if (seen.len() === count) break;
        }
    } catch (e) {
        if (e.message !== "stop") { throw move(e); }
        note(99);
    }
    return move(seen);
}
export function takeNested(count: uint32): int32[] {
    const seq = nested();
    if (count === 0) return [];
    let seen: int32[] = [];
    for (const n of move(seq)) {
        seen.push(n);
        if (seen.len() === count) break;
    }
    return move(seen);
}
export function events(): int32[] { return notes(); }