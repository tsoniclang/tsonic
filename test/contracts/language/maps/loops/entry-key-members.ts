import { Map } from "common:collections";
import { isEmpty, startsWith } from "common:text";
export function run(): boolean { let ages = new Map<string, int32>(); ages.set("abc", 3); for (const entry of ages) return !(entry).key.isEmpty() && entry.key.startsWith("a") && entry.value === 3; return false; }