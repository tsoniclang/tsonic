function f(g: (() => void) | null): void { let n = 1; (g ?? ((): void => { n = 2; }))(); }
export function main(): void {}