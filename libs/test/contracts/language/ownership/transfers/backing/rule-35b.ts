import { Map } from "common:collections";
function take(xs: owned<string[]>): void {}
function read(xs: string[]): void {}
export function run(m: Map<string, string[]>, k: string): void { const x = m.get(k); if (x !== null) take(move(x)); }