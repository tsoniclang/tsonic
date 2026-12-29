function edit(a: mut<int32>, b: mut<int32>): void { a += 1; b += 2; }
export function change(a: mut<int32[65536]>): void { edit(a[2], a[65000]); }
export function changeLarge(): int32[] {
    let a: int32[65536] = new int32[65536]();
    change(a);
    let sum: int32 = 0;
    for (const x of a) { sum += x; }
    return [a[2], a[65000], sum];
}