import type { S } from "./native.ts";
class V { a: borrow<string[], a>; constructor(a: string[]) { this.a = a; } } class C { constructor() {} } export function f(s: S): void { const c = s.get<C>(); }