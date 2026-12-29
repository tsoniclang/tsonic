import { Unknown } from "common:interop";
export function text(): string | null { return Unknown.from(0).asString(); }
export function truth(): boolean | null { return Unknown.from(0).asBoolean(); }
export function number(): int32 | null { return Unknown.from(0).asNumber<int32>(); }
export function absent(): boolean { return Unknown.from(0).isAbsent(); }