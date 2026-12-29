import { Unknown } from "common:interop";
export function wide(a: int64): float64 | null { return Unknown.from(a).asNumber<float64>(); }
export function same(a: int64): int64 | null { return Unknown.from(a).asNumber<int64>(); }
export function unsigned(a: int64): uint64 | null { return Unknown.from(a).asNumber<uint64>(); }
export function small(a: uint64): int8 | null { return Unknown.from(a).asNumber<int8>(); }