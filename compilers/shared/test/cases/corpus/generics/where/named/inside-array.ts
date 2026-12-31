import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
export function run(): uint8 { const a: Month[2] = [Month(1), Month(4)]; return uint8(a[1]); }
