function f(k: mut<() => void>): void { let n = 1; k = (): void => { n = 2; }; }
export function main(): void {}