import { Arc } from "common:arc";
async function pau(): Task<int32> { return 1; }
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
@reference class N { v: int32; constructor() { this.v = 1; } }
async function f(): Task<int32> { const n = new Arc<P>(new P(1)); await pau(); return n.value.n; }
export function main(): void {}