import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
function scalar<K extends uint8 | uint16>(k: K): boolean { return true; }
export function run(): boolean { return scalar(Month(5)); }
