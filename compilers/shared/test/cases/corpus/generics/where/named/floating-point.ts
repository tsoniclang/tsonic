import { comptime, where } from "lang:comptime";
function positive(n: float64): boolean { return n > 0.0; }
type Price = float64 & where<positive, _>;
export function run(): float64 { return float64(Price(4.5)); }
