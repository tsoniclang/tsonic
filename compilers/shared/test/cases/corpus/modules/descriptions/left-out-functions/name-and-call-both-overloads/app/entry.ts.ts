import { abs } from "./native.ts";
export function run(): int32 { return abs(true) ? unsafe(() => abs(-21)) : 0; }