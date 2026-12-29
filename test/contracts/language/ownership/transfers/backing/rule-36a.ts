import { Map } from "common:collections";
export function run(m: Map<string, int32>, k: string): int32 | null { return m.get(k); }