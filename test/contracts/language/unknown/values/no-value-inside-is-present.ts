import { Unknown } from "common:interop";
function pick(kind: int32): Unknown | null { return kind === 0 ? null : kind === 1 ? Unknown.from(null) : Unknown.from("a"); }
export function kind(a: int32): string { const v = pick(a); if (v === null) return "nothing"; return v.isAbsent() ? "absent" : v.asString() ?? "other"; }