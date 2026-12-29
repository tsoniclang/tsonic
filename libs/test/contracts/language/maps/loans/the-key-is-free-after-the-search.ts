import { Map } from "common:collections";
export function run(items: Map<string, int32>, name: mut<string>): int32 { const one: borrow<int32> = items[name]; name = "b"; return one; }