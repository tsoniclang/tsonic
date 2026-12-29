function see(n: int32): void {}
function run(k: () => void): void { k(); }
function f(): void { let n = 1; let k = (): void => {}; try { k = (): void => { n = 2; }; see(1); } finally { run(k); } }
export function main(): void {}