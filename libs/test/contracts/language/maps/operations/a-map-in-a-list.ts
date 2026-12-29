import { Map } from "common:collections";
export function run(): int32 { let all: Map<string, int32>[] = []; all.push(new Map<string, int32>()); all[0].set("a", 4); return all[0]["a"]; }