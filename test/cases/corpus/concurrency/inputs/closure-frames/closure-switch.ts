export function run(n: int32): string {
    let g: () => string;
    switch (n) { case 8: { const word = `a string long enough to own storage: ${n}`; g = move((): string => word); } default: { g = (): string => "other"; } }
    const other = `a second string long enough to own storage: ${n + 1}`;
    return g() + other;
}