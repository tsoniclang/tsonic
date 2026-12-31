import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
import { native, attr } from "lang:attributes";
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }), { x: native({ escapes: "no", writes: ["replace", "none"] }) });
declare function replace(x: mut<{ m: Month }>): void;
export function run(): uint8 { let x: { m: Month } = { m: Month(2) }; replace(x); return uint8(x.m); }
