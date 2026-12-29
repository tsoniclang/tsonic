import { Map } from "common:collections";
function show(n: int32): void {}
export function run(ages: Map<string, int32>): void { for (const entry of ages) show(entry); }