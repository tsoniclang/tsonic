import { later } from "./turn";
async function pause(): Task<void> { await later(); }
class B { items: int32[]; constructor() { this.items = [1]; } all(): borrow<int32[]> { return this.items; } }
async function total(b: owned<B>): Task<int32> { let sum: int32 = 0; for (const n of b.all()) { await pause(); sum += n; } return sum; }
export async function run(): Task<int32> { return await total(new B()); }