import { Arc } from "common:arc";
import { Unknown } from "common:interop";
export function f(v: Unknown): string | null { const s = new Arc<Unknown>(v); return s.value.asString(); }