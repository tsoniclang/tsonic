import { parseFloat64 } from "common:text";
const result = parseFloat64("1e999999999999999999999999999999");
export function run(): float64 | null { return result; }