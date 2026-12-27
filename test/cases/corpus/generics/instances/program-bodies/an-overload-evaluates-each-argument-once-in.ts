function next(n: mut<int32>): int32 { n += 1; return n; }
function pick(x: int32, y: int32, n: int16): int32 { return 0; }
function pick(x: int32, y: int32, n: int32): int32 { return x * 10 + y + n; }
export function run(): int32 {
    let count = 0;
    const result = pick(next(count), next(count), 28);
    return result + count;
}