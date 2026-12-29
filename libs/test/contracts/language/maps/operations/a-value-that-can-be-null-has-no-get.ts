import { Map } from "common:collections";
export function run(items: Map<string, int32 | null>): boolean { return items.get("a") === null; }