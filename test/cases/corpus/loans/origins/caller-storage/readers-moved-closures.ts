class Pixel {
    red: int32;
    constructor(n: int32) { this.red = n; }
}
function reader(pixel: Pixel): () => int32 { return () => pixel.red; }
function snapshot(value: owned<int32>): () => int32 { return move(() => value); }
function run(f: () => int32): int32 { return f(); }
export function choose(first: boolean): int32 {
    if (first) return run(() => 1);
    return run(() => 2);
}
export function read(n: int32): int32 {
    const p = new Pixel(n);
    const f = reader(p);
    const g = snapshot(n);
    return run(f) + run(g);
}