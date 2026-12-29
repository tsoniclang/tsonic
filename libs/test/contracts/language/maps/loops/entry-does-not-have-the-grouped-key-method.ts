import { Map } from "common:collections";
import { startsWith } from "common:text";
export function run(ages: Map<string, int32>): boolean { for (const entry of ages) return (entry).startsWith("a"); return false; }