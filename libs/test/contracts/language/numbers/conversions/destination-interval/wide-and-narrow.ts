import { toInt8 } from "common:checked";
export function small(x: int64): int8 { return toInt8(x); }
        export function wide(x: float64): uint64 { return uint64(x); }
        export function roundTrip(x: uint64): uint32 { return uint32(x); }