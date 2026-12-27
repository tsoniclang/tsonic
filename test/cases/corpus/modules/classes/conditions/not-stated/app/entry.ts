import { Stats } from "files";
function give<T extends Sendable>(x: T): void {}
export function f(s: Stats): void { give(s); }