import { Stats } from "files";
export function f(s: Stats): void { unsafe(() => s.raw()); }