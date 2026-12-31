import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
type Equivalent = uint8 & where<isMonth, _>;
type Alias = Equivalent;
export function run(): uint8 { const m: Month = Alias(3); return uint8(m); }
