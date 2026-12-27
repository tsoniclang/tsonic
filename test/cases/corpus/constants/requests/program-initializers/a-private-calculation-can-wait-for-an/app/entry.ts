import { amount } from "./math.js";
const total = comptime(add(2));
function add(n: int32): int32 { return n + amount; }
export function run(): int32 { return total + amount; }