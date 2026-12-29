function see(n: int32): void {}
function f(): void { let n = 1; ((): void => { n = 2; })(); see(n); }
export function main(): void {}