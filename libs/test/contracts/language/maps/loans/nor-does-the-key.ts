import { Map } from "common:collections";
function grow(items: mut<Map<string, int32>>): string { items.clear(); return "a"; }
export function run(items: mut<Map<string, int32>>): int32 { return items[grow(items)]; }