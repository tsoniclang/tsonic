import { Unknown } from "common:interop";
export function f(a: Unknown): string | null { return a.asNumber<string>(); }