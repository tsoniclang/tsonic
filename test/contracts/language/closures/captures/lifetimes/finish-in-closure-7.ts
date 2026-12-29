import { Weak } from "common:arc";
class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
export function f(t: owned<Weak<Tx>>): void { const k = move((): void => { const s: borrow<Weak<Tx>> = t; }); }