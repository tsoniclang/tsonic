function see(n: int32): void {}
function f(): void { let n = 1; let k = (): void => { n = 2; }; k(); see(n); k(); }
export function main(): void {}