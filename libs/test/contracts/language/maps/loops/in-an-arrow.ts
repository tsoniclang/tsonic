import { Map } from "common:collections";
import { byteCount } from "common:text";
export function run(): int32 { let ages = new Map<string, int32>(); ages.set("abc", 4); for (const entry of ages) { const get = (): int32 => entry.value * 10 + int32(entry.key.byteCount()); return get(); } return 0; }