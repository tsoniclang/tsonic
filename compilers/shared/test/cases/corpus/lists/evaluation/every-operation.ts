function made(): uint32 {
    let a: int32[] = [];
    for (let i: int32 = 0; i < 5; i += 1) a.push(i * i);
    const x = a.remove(1);
    a.resize(6, 9);
    a.resize(5, 1);
    const y = a.pop() ?? 0;
    a.reserve(100);
    return uint32(x * 1000 + y * 100 + a[3] + a[0]) + a.len();
}
const n: uint32 = comptime(made());
export function run(): void { const a: int32[n] = []; }