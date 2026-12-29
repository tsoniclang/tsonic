import { Arc } from "common:arc";
class V { a: borrow<int32, a>; b: borrow<int32, b>; constructor(a: int32, b: int32) { this.a = a; this.b = b; } }
function f(x: int32): void { const s = new Arc<V>(new V(x, x)); }
export function main(): void {}