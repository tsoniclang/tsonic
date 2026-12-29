import { Map } from "common:collections";
import { startsWith } from "common:text";
export function run(ages: Map<string, int32>): void { for (const entry of ages) { const get = (): boolean => entry.startsWith("a"); } }