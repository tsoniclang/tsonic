import { Map } from "common:collections";
export function run(items: mut<Map<string, int32[]>>): uint32 { const one: borrow<int32[]> = items["a"]; items.remove("b"); return one.len(); }