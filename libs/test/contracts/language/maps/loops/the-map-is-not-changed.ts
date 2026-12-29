import { Map } from "common:collections";
export function run(ages: mut<Map<string, int32>>): void { for (const entry of ages) ages.remove("a"); }