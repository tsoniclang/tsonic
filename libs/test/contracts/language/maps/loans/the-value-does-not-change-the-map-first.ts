import { Map } from "common:collections";
function grow(items: mut<Map<string, int32>>): int32 { items.clear(); return 1; }
export function run(items: mut<Map<string, int32>>): void { items["a"] = grow(items); }