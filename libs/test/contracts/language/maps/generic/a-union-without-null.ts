import { Map } from "common:collections";
function dropOne<T extends Clone>(m: mut<Map<string, T>>): boolean { return m.remove("a") === null; }
export function run(m: mut<Map<string, int32 | string>>): boolean { return dropOne<int32 | string>(m); }