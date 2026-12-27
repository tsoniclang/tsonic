function see(n: int32): void {}
function run(k: () => void): void { k(); }
function f(b: boolean): void { let n = 1; let k = (): void => {}; try { k = (): void => { n = 2; }; see(1); } finally { k = (): void => {}; } run(k); }
export function main(): void {}