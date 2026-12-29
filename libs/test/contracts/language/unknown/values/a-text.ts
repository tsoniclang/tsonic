import { Unknown } from "common:interop";
export function text(): string | null { return Unknown.from("a").asString(); }
export function truth(): boolean | null { return Unknown.from("true").asBoolean(); }
export function number(): int32 | null { return Unknown.from("3").asNumber<int32>(); }
export function absent(): boolean { return Unknown.from("").isAbsent(); }