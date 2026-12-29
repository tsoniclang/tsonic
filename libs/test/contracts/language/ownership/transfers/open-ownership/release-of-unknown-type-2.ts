import { Arc } from "common:arc";
class Tx { n: int32; constructor(n: int32) { this.n = n; } @finish commit(this: owned<Tx>): void { } }
function f<T>(m: owned<Arc<T>>, t: owned<Tx>): void { { const k = move(m); } move(t).commit(); }
export function g(own: owned<Tx>, k: owned<() => void>): void { f<() => void>(new Arc<() => void>(move(k)), move(own)); }