import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
function other(n: uint8): boolean { return n >= 1 && n <= 12; }
type Other = uint8 & where<other, _>;
export function run(): boolean { const m: Other = Month(3); return true; }
