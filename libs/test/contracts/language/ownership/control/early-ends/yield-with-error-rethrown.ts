import { Arc } from "common:arc";
import {record, notes} from "./boundary";
class Token {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Token>): void { record(this.id); }
}
async function* items(): AsyncSequence<int32> {
    const held = new Arc<Token>(new Token(42));
    try { yield held.value.id; }
    catch (error) { throw move(error); }
    record(held.value.id + 1);
}
export async function run(): Task<int32[]> {
    for await (const item of items()) { record(item + 10); break; }
    return notes();
}