import { later } from "./turn";
async function pause(): Task<int32> { await later(); return 1; }
class Bag { n: int32; constructor() { this.n = 1; }
async *items(this: owned<Bag>): AsyncSequence<int32> { yield this.n; yield await pause(); }
*plain(this: owned<Bag>): Sequence<int32> { yield this.n; }
static async *both(n: owned<int32>): AsyncSequence<int32> { yield* new Bag().items(); yield n; }
static *one(): Sequence<int32> { yield 1; }
private *hidden(this: owned<Bag>): Sequence<int32> { yield this.n; } }
export async function* rows(count: owned<uint32>): AsyncSequence<int32> { for (let i: uint32 = 0; i < count; i += 1) yield await pause(); }
export async function run(): Task<int32> { let sum: int32 = 0; for await (const n of rows(3)) sum += n; for await (const n of Bag.both(2)) sum += n; for (const n of Bag.one()) sum += n; for (const n of new Bag().plain()) sum += n; return sum; }