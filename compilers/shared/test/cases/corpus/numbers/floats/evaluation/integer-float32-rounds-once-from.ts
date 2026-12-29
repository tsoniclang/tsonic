export function direct(value: uint64): float32 { return float32(value); }
export function viaDouble(value: uint64): float32 { return float32(float64(value)); }
const exact: float32 = direct(9_223_372_586_610_589_697);
const detour: float32 = viaDouble(9_223_372_586_610_589_697);export function main(): void {}
export function readExact():float32{return exact;}
export function readDetour():float32{return detour;}