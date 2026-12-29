function f(): void { let n = 1; let k = (): void => { n = 2; }; k = move(k); k(); }
export function main(): void {}