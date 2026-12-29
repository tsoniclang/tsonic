import { Map } from "common:collections";
export function run(ages: Map<string, int32>): void { for (const entry of ages) { const get = (): int32 => entry; } }