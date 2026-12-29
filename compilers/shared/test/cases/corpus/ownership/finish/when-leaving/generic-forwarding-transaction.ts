import { record as note, notes } from "./boundary";
class Token {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop release(this: mut<Token>): void { note(this.id); }
}
function fail(d: int32): int32 { return 1 / d; }
class Transaction {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @finish commit(this: owned<Transaction>): void { note(1); fail(this.id); }
    @finish rollback(this: owned<Transaction>): void { note(2); }
}
function relay<T>(value: owned<T>): T { return move(value); }
function save(tx: owned<Transaction>, accept: boolean): void {
    if (accept) move(tx).commit();
    else move(tx).rollback();
}
export function run(id: int32, accept: boolean): void {
    save(relay(new Transaction(id)), accept);
    note(3);
}
export function events(): int32[] { return notes(); }