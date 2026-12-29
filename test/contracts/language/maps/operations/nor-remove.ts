import { Map } from "common:collections";
export function run(items: mut<Map<string, int32 | null>>): void { items.remove("a"); }