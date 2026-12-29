import { Map } from "common:collections";
export function run(ages: Map<string, int32>): int32 { for (const entry of ages) return entry.key.value; return 0; }