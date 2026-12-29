import { Unknown } from "common:interop";
export function f(a: Unknown): int32 | null { return a.asNumber<int32, int32>(); }