import { later } from "./turn";
import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(n: int32) { this.id = n; }
    @drop dispose(this: mut<Token>): void { note(this.id); }
}
export function make(n: int32): Token { return new Token(n); }
export function end(owner: owned<Token>): void {}
async function compute(n: owned<int32>): Task<int32> { await later(); return 42 / n; }
export async function read(t: Token, n: owned<int32>): Task<int32> {
    const id = t.id;
    const held = new Token(2);
    const part = await compute(n);
    return id + part + held.id;
}
export async function get(n: owned<int32>): Task<int32> {
    const input = make(3);
    const task = read(input, n);
    end(move(input));
    return await move(task);
}
export function events(): int32[] { return notes(); }