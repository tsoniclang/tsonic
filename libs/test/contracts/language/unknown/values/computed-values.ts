import { add } from "common:checked";
import { Unknown } from "common:interop";
export function text(a: string): string | null { return Unknown.from(`${a}!`).asString(); }
export function number(a: int32): int32 | null { return Unknown.from(add(a, 1)).asNumber<int32>(); }
export function truth(a: int32): boolean | null { return Unknown.from(a > 1).asBoolean(); }