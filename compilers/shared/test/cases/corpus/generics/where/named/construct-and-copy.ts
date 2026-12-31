import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
export function run(n: uint8): uint8 { const m = Month(n); const copy: Month = m; return uint8(copy); }
