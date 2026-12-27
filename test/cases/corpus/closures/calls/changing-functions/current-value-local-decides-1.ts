function run(k: () => void): void { k(); }
function f(): void { let n = 1; let k = (): void => { n = 2; }; k = (): void => {}; run(k); }
export function main(): void {}