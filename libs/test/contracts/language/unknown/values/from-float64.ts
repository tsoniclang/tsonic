import { Unknown } from "common:interop";
export function byte(a: float64): uint8 | null { return Unknown.from(a).asNumber<uint8>(); }
export function whole(a: float64): int32 | null { return Unknown.from(a).asNumber<int32>(); }
export function single(a: float64): float32 | null { return Unknown.from(a).asNumber<float32>(); }
export function same(a: float64): float64 | null { return Unknown.from(a).asNumber<float64>(); }