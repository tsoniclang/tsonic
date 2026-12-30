import { wrappingAdd } from "lang:arithmetic";
const word = "yes";
const flag: boolean = word === "yes" || flag;
const n: uint64 = 18446744073709551615;
const sign: float64 = -0.0;
const choice: float64 | null = flag && wrappingAdd(n, 1) === 0 ? sign : null;
export function run(): float64 { return choice ?? 42.0; }