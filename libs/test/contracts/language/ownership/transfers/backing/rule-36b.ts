import { Map } from "common:collections";
export function run(m: Map<string, int32>, k: string): borrow<int32 | null, m> { return m.get(k); }