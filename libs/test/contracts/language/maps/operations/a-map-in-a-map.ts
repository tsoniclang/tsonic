import { Map } from "common:collections";
export function run(): int32 { let all = new Map<int32, Map<string, int32>>(); all.set(1, new Map<string, int32>()); all[1].set("a", 4); return all[1]["a"]; }