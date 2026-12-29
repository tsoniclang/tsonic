import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(n: int32) { this.id = n; }
    @drop dispose(this: mut<Token>): void { note(this.id); }
}
export function make(n: int32): Token { return new Token(n); }
export function end(owner: owned<Token>): void {}
async function quotient(divisor: owned<int32>): Task<int32> { return 12 / divisor; }
export async function sum(n: owned<int32>, fail: owned<int32>): Task<int32> {
    const outer = new Token(90);
    let total: int32 = 0;
    try {
        for (let i: int32 = 0; i < n; i += 1) {
            const inner = new Token(20 + i);
            try {
                note(i);
                const value = await quotient(i === fail ? 0 : 2);
                total += value;
            } finally { note(10 + i); }
        }
        return total;
    } finally { note(80); }
}
export function events(): int32[] { return notes(); }