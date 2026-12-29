import { Map } from "common:collections";
export function run(): int32 { let items = new Map<string, int32>(); items.set("a", 1); const one = items["a"]; items.set("b", one + 1); return items["b"]; }