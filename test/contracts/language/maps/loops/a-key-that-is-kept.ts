import { Map } from "common:collections";
export function run(ages: Map<string, int32>): string[] { let keys: string[] = []; for (const entry of ages) keys.push(entry.key); return move(keys); }