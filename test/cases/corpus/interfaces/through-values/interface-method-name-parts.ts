interface Shape { area(): int32; scaled(by: int32): int32; }
interface Counter { next(this: mut<this>): int32; }
interface Source<T> { read(): T; }
interface Part { value(): int32; key(by: int32): int32; release(): int32; constructor_(): int32; }
class Low implements Part {
    n: int32;
    constructor(n: int32) { this.n = n; }
    value(): int32 { return this.n; }
    key(by: int32): int32 { return this.n * by; }
    release(): int32 { return this.n + 1; }
    constructor_(): int32 { return this.n + 2; }
}
class High implements Part {
    log: mut<Low>;
    constructor(log: mut<Low>) { this.log = log; }
    value(): int32 { return 100; }
    key(by: int32): int32 { return 100 * by; }
    release(): int32 { return 101; }
    constructor_(): int32 { return 102; }
    @drop end(this: mut<High>): void { this.log.n += 1000; }
}
function all(part: Part): int32 { return part.value() + part.key(2) + part.release() + part.constructor_(); }
export function low(): int32 { const part: Part = new Low(5); return all(part); }
export function high(): int32 { let log = new Low(0); { const part: Part = new High(log); all(part); } return log.n; }