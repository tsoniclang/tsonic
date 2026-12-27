import { later } from "./turn";
async function pause(): Task<void> { await later(); }
class A { n: int32; constructor() { this.n = 1; } async f(this: owned<A>): Task<int32> { try { await pause(); } finally { this.n = 2; } return this.n; } }
export async function run(): Task<int32> { return await new A().f(); }