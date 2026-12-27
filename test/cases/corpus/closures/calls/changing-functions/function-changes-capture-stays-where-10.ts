function g(k: owned<() => void>): void { }
function f(): void { let n = 1; g((): void => { n = 2; }); }
export function main(): void {}