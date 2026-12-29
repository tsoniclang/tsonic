import { Weak } from "common:arc";
class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
export function f(b: owned<Weak<Tx>>): void { }