import { Map } from "common:collections";
export function run(): int32 { let m = new Map<string, int32>(); m.set("a", 4); const old = replace(m["a"], 5); return old * 10 + m["a"]; }