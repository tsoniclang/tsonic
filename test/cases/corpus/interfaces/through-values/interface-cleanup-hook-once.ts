import { record as note, notes } from "./boundary";
interface Shape { area(): int32; scaled(by: int32): int32; }
interface Counter { next(this: mut<this>): int32; }
interface Source<T> { read(): T; }
class Mark implements Shape {
    readonly n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Mark>): void { note(this.n); }
    area(): int32 { return this.n; } scaled(by: int32): int32 { return this.n * by; }
}
class Around implements Shape {
    inner: Shape; constructor(inner: owned<Shape>) { this.inner = move(inner); } @drop end(this: mut<Around>): void { note(100); }
    area(): int32 { return this.inner.area() + 1; } scaled(by: int32): int32 { return this.inner.scaled(by); }
}
class Plain implements Shape { area(): int32 { return 0; } scaled(by: int32): int32 { return by; } }
class Hold { shape: Shape; constructor(shape: owned<Shape>) { this.shape = move(shape); } }
function taken(s: owned<Shape>): int32 { note(50); return s.area(); }
function made(n: owned<int32>): Shape { if (n === 0) return new Plain(); return new Mark(n); }
function maybe(n: owned<int32>): Shape | null { return n < 0 ? null : made(n); }
function lent(s: Shape): int32 { return s.area(); }
export function local(n: int32): int32 { const s: Shape = new Mark(n); const t = made(n + 1); note(9); return s.area() + t.area(); }
export function loan(n: int32): int32 { const m = new Mark(n); const result = lent(m); note(9); return result; }
export function moved(n: int32): int32 { const s = made(n); const result = taken(move(s)); note(9); return result; }
export function early(n: int32): int32 { const s = made(1); if (n === 1) return taken(move(s)); return s.area() + 5; }
export function field(n: int32): int32 { let h = new Hold(new Mark(n)); h.shape = new Mark(n + 1); note(9); return h.shape.area(); }
export function nested(n: int32): int32 { const s: Shape = new Around(new Mark(n)); return s.area(); }
export function absent(n: int32): int32 { const s = maybe(n); return s === null ? 7 : s.area(); }
export function fails(n: int32): int32 { const s = made(3); return 6 / n + s.area(); }
export function events(): int32[] { return notes(); }