export function run(s: mut<int32>): int32 {
    const outer = move((): int32 => {
        let inner = move((): int32 => { s += 1; return s; });
        return s;
    });
    return s;
}
