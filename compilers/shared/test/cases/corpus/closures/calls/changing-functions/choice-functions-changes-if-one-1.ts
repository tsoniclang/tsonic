function f(b: boolean): void { let n = 1; let k = b ? (): void => { n = 2; } : (): void => {}; k(); }
export function main(): void {}