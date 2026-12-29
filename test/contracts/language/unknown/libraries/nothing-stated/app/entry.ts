import { Unknown } from "common:interop";
import { put, Stats } from "files";
export function f(s: Stats): void { put("a", Unknown.from(s)); }