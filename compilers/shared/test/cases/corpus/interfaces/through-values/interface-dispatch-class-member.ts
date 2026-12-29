interface Shape { area(): int32; scaled(by: int32): int32; }
interface Counter { next(this: mut<this>): int32; }
interface Source<T> { read(): T; }
class Tile implements Shape { area(): int32 { return 4; } scaled(by: int32): int32 { return 4 * by; } }
class Bar implements Shape {
    readonly n: int32; constructor(n: int32) { this.n = n; }
    scaled(by: int32): int32 { return this.n * by + 1; } area(): int32 { return this.n; }
}
function seen(s: Shape): int32 { return s.area() * 100 + s.scaled(2); }
function kept(s: owned<Shape>): int32 { return seen(s); }
function pick(n: int32): Shape { if (n === 0) return new Tile(); return new Bar(n); }
function maybe(n: int32): Shape | null { return n < 0 ? null : pick(n); }
export function read(n: int32): int32 { return seen(new Bar(n)); }
export function owns(n: int32): int32 { return kept(new Bar(n)); }
export function returned(n: int32): int32 { return seen(pick(n)); }
export function chosen(flag: boolean): int32 { const s: Shape = flag ? new Tile() : new Bar(3); return seen(s); }
export function absent(n: int32): int32 { const s = maybe(n); return s === null ? 7 : s.area(); }