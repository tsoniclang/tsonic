import { Unknown } from "common:interop";
export function text(): string | null { return Unknown.from(null).asString(); }
export function truth(): boolean | null { return Unknown.from(null).asBoolean(); }
export function number(): int32 | null { return Unknown.from(null).asNumber<int32>(); }
export function absent(): boolean { return Unknown.from(null).isAbsent(); }