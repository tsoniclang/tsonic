import { Map } from "common:collections";
function inner<T extends Clone>(m: mut<Map<string, T>>): void { m.remove("a"); }
function outer<T extends Clone>(m: mut<Map<string, T>>): void { inner<T>(m); }
export function run(m: mut<Map<string, int32 | null>>): void { outer<int32 | null>(m); }