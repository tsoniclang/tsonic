interface Shape { area(): int32; scaled(by: int32): int32; }
interface Counter { next(this: mut<this>): int32; }
interface Source<T> { read(): T; }
class Cell<T extends ImplicitlyCopyable> implements Source<T> { v: T; constructor(v: T) { this.v = v; } read(): T { return this.v; } }
class Pair<T extends ImplicitlyCopyable> implements Source<T> {
    first: int32; readonly second: T; constructor(first: owned<int32>, second: T) { this.first = first; this.second = second; } read(): T { return this.second; }
}
function number(s: Source<int32>): int32 { return s.read(); }
function long(s: Source<string>): int32 { return s.read() === "text" ? 1 : 0; }
function through<T extends Source<int32>>(v: T): int32 { return number(v); }
export function numbers(n: int32): int32 { return number(new Cell<int32>(n)); }
export function texts(): int32 { return long(new Cell<string>("text")) * 10 + long(new Cell<string>("other")); }
export function both(n: int32): int32 { return number(new Pair<int32>(1, n)) * 10 + long(new Pair<string>(1, "text")); }
export function bound(n: int32): int32 { const s: Source<int32> = new Cell<int32>(n); return through(new Pair<int32>(0, n + 1)) * 10 + through<Source<int32>>(s); }