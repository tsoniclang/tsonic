import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
export function run(): uint8 { const end: uint8 = 12; const n = end + 1; return uint8(Month(n)); }
