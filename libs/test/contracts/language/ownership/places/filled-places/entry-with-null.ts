import { Map } from "common:collections";
export function run(): int32 { let m = new Map<string, int32 | null>(); m.set("a", null); m["a"] ??= 3; m["a"] ??= 4; return m["a"] ?? 0; }