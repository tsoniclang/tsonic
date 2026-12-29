import { attr, native } from "lang:attributes";
class View implements Copyable { value: borrow<int8, x>; constructor(x: int8) { this.value = x; } }
type Forward = (v: owned<View>) => View;
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }), { v: native({ escapes: "result", keeps: false }) });
export declare function foreign(v: owned<View>): View;
function f(): Forward { return foreign; }
export function run(x: int32): int32 { const op = f(); const n = int8(x); const v = op(new View(n)); return int32(v.value); }