import { Mutex } from "common:mutex";
class V implements Clone { v: borrow<int32, x>; constructor(x: int32) { this.v = x; } }
function f(n: int32): void { new Mutex<V>(new V(n)); }
export function main(): void {}