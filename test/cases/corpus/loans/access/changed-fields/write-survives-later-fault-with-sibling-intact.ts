class Pair {
    red: int32; green: int32;
    constructor() { this.red = 0; this.green = 0; }
}
function fail(target: mut<int32>, by: int32): int32 {
    target += 1;
    return target / by;
}
export function run(p: mut<Pair>, n: int32): int32 { return fail(p.red, n); }
export function checkFault(): void {
    let p = new Pair();
    p.red = 41;
    p.green = -5;
    run(p, 0);
}
export function checkAfterFault(): int32[] {
    let p = new Pair();
    p.red = 41;
    p.green = -5;
    try { run(p, 0); } catch (error) {}
    return [p.red, p.green];
}