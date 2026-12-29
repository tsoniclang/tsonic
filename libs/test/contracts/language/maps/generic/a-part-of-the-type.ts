import { Map } from "common:collections";
function dropOne<T extends Clone>(m: mut<Map<string, T | string>>): void { m.remove("a"); }
export function run(m: mut<Map<string, int32 | string | null>>): void { dropOne<int32 | null>(m); }