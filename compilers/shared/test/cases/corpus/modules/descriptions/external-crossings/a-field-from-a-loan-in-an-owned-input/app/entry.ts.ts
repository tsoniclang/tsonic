import { seen } from "./native.ts";
export function run(x: int32): int32 { return seen<int32[]>([1]).v; }