import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
import { native, attr } from "lang:attributes";
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }));
declare function supply<T>(): T;
export function run(): uint8 { return uint8(supply<Month>()); }
