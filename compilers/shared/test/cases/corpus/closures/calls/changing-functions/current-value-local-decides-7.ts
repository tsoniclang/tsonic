function f(): void { let n = 1; let j = (): void => { n = 2; }; let k = move(j); k(); }
export function main(): void {}