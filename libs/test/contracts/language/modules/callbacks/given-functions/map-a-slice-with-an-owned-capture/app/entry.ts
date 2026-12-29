import { trim } from "common:text";
import { map } from "g";
export function run(t: string): string[] { const end = t.trim(); return map(["a", "b"], move((x) => `${x}${end}`)); }