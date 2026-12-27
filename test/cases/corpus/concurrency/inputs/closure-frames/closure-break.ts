export function run(n: int32): string {
    let g: () => string;
    while (true) { if (n === 8) { const word = `a string long enough to own storage: ${n}`; g = move((): string => word); break; } g = (): string => "other"; break; }
    const other = `a second string long enough to own storage: ${n + 1}`;
    return g() + other;
}