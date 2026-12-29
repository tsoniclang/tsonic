function change(f: mut<(x: int32) => int32>): int32 { return f(1); }
export function choose(a: boolean, b: boolean, g: (x: int32) => int32): int32 {
    let total = 1;
    let f = (x: int32): int32 => { total += x; return total; };
    return (a ? (b ? f : g) : g)(change(f));
}