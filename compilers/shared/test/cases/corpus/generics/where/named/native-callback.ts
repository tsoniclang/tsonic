import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
import { native, attr } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "program", requires: "nothing" }), { f: native({ keeps: true, calls: ["during"], accepts: "native" }) });
declare function invoke(f: owned<(m: Month) => uint8>): uint8;
export function run(): uint8 { return invoke(m => uint8(m)); }
