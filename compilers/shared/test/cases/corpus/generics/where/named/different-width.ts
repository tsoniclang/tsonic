import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
export function run(): uint16 { return uint16(Month(1)); }
