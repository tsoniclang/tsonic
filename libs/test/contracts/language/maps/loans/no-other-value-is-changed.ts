import { Map } from "common:collections";
export function run(items: mut<Map<string, int32>>): int32 { const one: borrow<int32> = items["a"]; items["b"] = 2; return one; }