import { Arc } from "common:arc";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function see(n: int32): int32 { return n; }
function mks(): Arc<P> { return new Arc<P>(new P(1)); }
function f(): void { see(mks().value.n); const p: borrow<P> = mks().value; }
export function main(): void {}