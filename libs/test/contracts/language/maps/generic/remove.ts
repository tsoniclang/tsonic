import { Map } from "common:collections";
function dropOne<T extends Clone>(m: mut<Map<string, T>>): void { m.remove("a"); }
export function run(m: mut<Map<string, int32 | null>>): void { dropOne<int32 | null>(m); }