import { Mutex } from "common:mutex";
class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
class X { t: Tx; constructor(t: owned<Tx>) { this.t = move(t); } }
export function f(t: owned<X>): void { const s = new Mutex<X>(move(t)); }