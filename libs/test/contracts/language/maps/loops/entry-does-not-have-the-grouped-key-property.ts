import { Map } from "common:collections";
import { isEmpty } from "common:text";
export function run(ages: Map<string, int32>): boolean { for (const entry of ages) return (entry).isEmpty(); return false; }