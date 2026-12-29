import { Arc } from "common:arc";
class P { n: int32; m: int32; constructor(n: int32) { this.n = n; this.m = n; } }
function f(): void { new Arc<int32>(true); new Arc<P>(1); new Arc<void>(1); }
export function main(): void {}