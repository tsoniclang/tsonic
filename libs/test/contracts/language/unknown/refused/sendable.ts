import { Unknown } from "common:interop";
function g<T extends Send>(x: T): void {}
export function f(v: Unknown): void { g(v); }