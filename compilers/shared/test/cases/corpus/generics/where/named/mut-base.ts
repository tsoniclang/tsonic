import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
function set(n: mut<uint8>): void { n = 99; }
export function run(): uint8 { let m = Month(4); set(m); return uint8(m); }
