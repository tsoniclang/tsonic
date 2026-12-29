function twice(n: int32): int32 { return n + n; }

export function run(): int32 {
    let total = 0;
    for (let i = 0; i < 10; i += 1) {
        if (i === 3) continue;
        if (i === 8) break;
        total += twice(i);
    }
    return total;
}