import { Map } from "common:collections";
export function run(): int32 { let m = new Map<string, int32>(); m["a"] ??= 3; return 1; }