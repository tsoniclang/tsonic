function put(a: mut<int32>, v: int32): void { a = v; }
export function run(flag: boolean): int32 {
    let x: int32 | null = flag ? 3 : null;
    let y = 4;
    let p: mut<int32> = x ?? y;
    put(p, 5);
    return (x ?? 0) * 10 + y;
}