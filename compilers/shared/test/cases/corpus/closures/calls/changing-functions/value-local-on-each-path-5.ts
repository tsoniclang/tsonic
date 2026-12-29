function see(n: int32): void {}
function run(k: () => void): void { k(); }
function f(b: boolean): void { let n = 1; let k = (): void => {}; try { if (b) { k = (): void => { n = 2; }; return; } see(1); } finally { see(2); } run(k); }
export function main(): void {}