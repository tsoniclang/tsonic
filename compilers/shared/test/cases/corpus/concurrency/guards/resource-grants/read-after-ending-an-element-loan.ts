function edit(x: mut<int32>): mut<int32> { return x; }
function clear(x: mut<int32 | null>): void { x = null; }
export function run(): int32 {
    let a: (int32 | null)[2] = [4, 8];
    if (a[0] === null) return 0;
    let child: mut<int32> = edit(a[0]);
    child += 1;
    const n = child;
    clear(a[0]);
    return a[0] === null ? n : 0;
}