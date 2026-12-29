import { later } from "./turn";
class A { n: int32; constructor() { this.n = 1; } }
async function* rows(): AsyncSequence<A> { await later(); yield new A(); }
export async function run(): Task<int32> { let sum: int32 = 0; for await (const a of rows()) { const lent: borrow<A> = a; sum += lent.n; } return sum; }