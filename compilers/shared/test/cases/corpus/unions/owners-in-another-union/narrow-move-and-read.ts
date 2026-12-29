import { record as note, notes } from "./boundary";
class A { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<A>): void { note(this.n); } }
class B { m: int32; constructor(m: int32) { this.m = m; } @drop end(this: mut<B>): void { note(this.m); } }
function make(kind: int32): A | B | null { return kind === 0 ? null : kind === 1 ? new A(1) : new B(2); }
function one(v: owned<A | null>): int32 { return v === null ? 7 : v.n; }
function text(v: owned<A | string>): int32 { return is<A>(v) ? v.n : 5; }
export function narrow(kind: int32): int32 { const v = make(kind); if (is<B>(v)) return v.m; return one(move(v)); }
export function other(kind: int32): int32 { const v = make(kind); if (v === null || is<B>(v)) return 0; return text(move(v)); }
export function reads(kind: int32): int32 { const v = make(kind); return v === null || is<A>(v) ? seen(v) : v.m; }
function seen(v: A | null): int32 { return v === null ? 7 : v.n; }
export function events(): int32[] { return notes(); }