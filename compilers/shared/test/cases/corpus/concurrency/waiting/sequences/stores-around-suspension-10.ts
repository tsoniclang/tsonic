import { later } from "./turn";
@reference class N { v: int32; constructor() { this.v = 1; } }
async function f(): Task<int32> { const n = new N(); return n === await gp() ? 1 : 2; }
async function gp(): Task<N> { await later(); return new N(); }
export async function run(): Task<int32> { return await f(); }