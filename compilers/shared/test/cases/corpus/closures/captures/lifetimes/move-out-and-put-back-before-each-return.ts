class R {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<R>): void {}
}
function value(r: owned<R>): int32 { return r.n; }
export function run(): int32 {
    let r = new R(5);
    let next = move((): int32 => {
        const before = value(move(r));
        r = new R(before + 1);
        return before;
    });
    const a = next();
    const b = next();
    return 10 * a + b;
}