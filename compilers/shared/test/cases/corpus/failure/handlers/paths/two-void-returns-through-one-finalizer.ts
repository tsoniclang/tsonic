function visit(n: mut<int32>, flag: boolean): void {
    try {
        if (flag) { n += 2; return; }
        n += 4; return;
    } finally { n = n * 10 + 3; }
}
export function run(flag: boolean): int32 { let n: int32 = 0; visit(n, flag); return n; }