function f(): void { let n = 1; let k: (() => void) | null = (): void => { n = 2; }; }
export function main(): void {}