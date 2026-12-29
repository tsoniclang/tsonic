import { Unknown } from "common:interop";
export function last(): int32 | null { let v = Unknown.from("a"); v = Unknown.from(7); return v.asNumber<int32>(); }