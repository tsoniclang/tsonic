export function run(n: int32): string {
    const word = `a string long enough to own storage: ${n}`;
    const g = move((): string => word);
    const other = `a second string long enough to own storage: ${n + 1}`;
    return g() + other;
}