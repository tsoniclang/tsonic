import { Map } from "common:collections";
function read(xs: string[]): void {}
export function run(m: mut<Map<string, string[]>>, k: string): void { const v = m.get(k); if (v !== null) { m.clear(); read(v); } }