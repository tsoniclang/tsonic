import { Unknown } from "common:interop";
function pick(inside: boolean): Unknown | string { return inside ? Unknown.from("a") : "a"; }
export function kind(inside: boolean): string { const v = pick(inside); return is<string>(v) ? "text" : "unknown"; }