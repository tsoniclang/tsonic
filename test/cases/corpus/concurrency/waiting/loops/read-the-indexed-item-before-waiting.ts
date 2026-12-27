import { later } from "./turn";
async function pause(): Task<void> { await later(); }
class A { n: int32; constructor(n: int32) { this.n = n; } }
class B implements Indexed<A> { items: A[]; constructor() { this.items = [new A(1), new A(7)]; } count(): uint32 { return this.items.count; } at(position: uint32): borrow<A, this> { return this.items[position]; } }
async function total(b: owned<B>): Task<int32> { let n: int32 = 0; for (const a of b) { n += a.n; await pause(); } return n; }
export async function run(): Task<int32> { return await total(new B()); }