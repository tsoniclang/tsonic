function f(b: boolean): void { let n = 1; const k = b ? (): void => { n = 2; } : (): void => {}; }
export function main(): void {}