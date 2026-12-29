import { Map } from "common:collections";
export function run(items: mut<Map<string, int32 | null>>): boolean { return items.replace("a", 1) === null; }