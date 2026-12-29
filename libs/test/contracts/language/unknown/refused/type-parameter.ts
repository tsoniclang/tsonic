import { Unknown } from "common:interop";
export function f<N extends Clone>(a: Unknown): N | null { return a.asNumber<N>(); }