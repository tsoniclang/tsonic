import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(n: int32) { this.id = n; }
    @drop dispose(this: mut<Token>): void { note(this.id); }
}
async function step(n: owned<int32>): Task<int32> { return n; }
async function fail(n: owned<int32>): Task<int32> { note(n); throw new Error("own"); }
class Account {
    total: int32;
    constructor(n: int32) { this.total = n; }
    async sum(this: owned<Account>, more: owned<int32>): Task<int32> { return this.total + await step(more); }
    static async twice(n: owned<int32>): Task<int32> { return await step(n) * 2; }
}
export async function methods(): Task<int32> { return await new Account(3).sum(4) + await Account.twice(5); }
export async function arrows(): Task<int32> {
    const held = new Token(6);
    const add = async (n: owned<int32>): Task<int32> => { const own = new Token(n); return await step(n) + own.id; };
    return await add(2) + held.id;
}
export function events(): int32[] { return notes(); }