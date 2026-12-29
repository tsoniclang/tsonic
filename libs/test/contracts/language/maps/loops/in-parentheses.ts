import { Map } from "common:collections";
export function run(ages: Map<string, int32>): int32 { for (const entry of ages) return (entry).value; return 0; }