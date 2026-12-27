function f(): void { let n = 1; let k = (): void => { n = 2; }; const j: borrow<() => void> = k; }
export function main(): void {}