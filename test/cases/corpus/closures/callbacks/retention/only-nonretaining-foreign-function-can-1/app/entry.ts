import { attr, native } from "lang:attributes";

class View implements Copyable {
    value: borrow<int8, x>;
    constructor(x: int8) { this.value = x; }
}
type Forward = (v: owned<View>) => View;
function pass(v: owned<View>): View { return move(v); }
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }), { v: native({ escapes: "result", keeps: false }) });
export declare function foreign(v:owned<View>):View;function f():Forward { return foreign; }export function main(): void {}