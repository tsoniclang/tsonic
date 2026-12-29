function see(n: int32): void {}
function run(k: () => void): void { k(); }
function f(): void { let n = 1; let k = (): void => {}; try { see(1); k = (): void => { n = 2; }; } finally { run(k); } }
export function main(): void {}