import { Map } from "common:collections";
function dropOne<T extends Clone>(m: mut<Map<string, T>>): void { m.remove("a"); }
export function run(a: mut<Map<string, int32>>, b: mut<Map<string, int32 | null>>): void { dropOne<int32>(a); dropOne<int32 | null>(b); }