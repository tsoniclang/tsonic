import { Map } from "common:collections";
function change<T extends Clone>(m: mut<Map<string, T>>, value: owned<T>): boolean { return m.replace("a", move(value)) === null; }
export function run(m: mut<Map<string, int32 | null>>): void { change<int32 | null>(m, 1); }