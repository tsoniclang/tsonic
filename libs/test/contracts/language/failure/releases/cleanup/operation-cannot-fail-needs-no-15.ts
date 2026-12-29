import { negate } from "common:checked";
class T { v: int32; constructor(v: int32) { this.v = v; } @finish end(this: owned<T>): void {} }
function f(n: int32, u: uint32, x: float64): void { const t = new T(1); const a = negate(n); move(t).end(); }
export function main(): void {}