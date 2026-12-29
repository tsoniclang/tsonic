import { Unknown } from "common:interop";
export function text(): string | null { return Unknown.from(false).asString(); }
export function truth(): boolean | null { return Unknown.from(false).asBoolean(); }
export function number(): int32 | null { return Unknown.from(true).asNumber<int32>(); }
export function absent(): boolean { return Unknown.from(false).isAbsent(); }