import { Map } from "common:collections";
function read<T extends Copy>(m: Map<string, T>): T | null { return m.get("a"); }
export function run(m: Map<string, int32 | null>): boolean { return read<int32 | null>(m) === null; }