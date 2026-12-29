function next(n: mut<int32>): int32 { n += 1; return n; }
function choose(a: boolean, b: boolean, g: (x: int32) => int32): int32 {
    let count = 0; let total = 1;
    let f = (x: int32): int32 => { total += x; return total; };
    const result = (a ? (b ? f : g) : g)(next(count));
    return count * 100 + result;
}
function other(x: int32): int32 { return 10 + x; }
export function run(): int32[] { return [choose(true, true, other), choose(true, false, other), choose(false, true, other)]; }