import { comptime, where } from "lang:comptime";
function isMonth(n: uint8): boolean { return n >= 1 && n <= 12; }
type Month = uint8 & where<isMonth, _>;
function valid(n: uint8): boolean { return n > 0; }
type Day = uint8 & where<valid, _>;
function test(n: Month | Day | uint8): int32 { if (is<Month>(n)) { return 1; } if (is<Day>(n)) { return 2; } return 3; }
export function run(): int32 { const d: uint8 = 3; return test(Month(3)) * 100 + test(Day(3)) * 10 + test(d); }
