function run(k: () => void): void { k(); }
function f(b: boolean): void { let n = 1; let k = (): void => {}; while (b) { run(k); k = (): void => { n = 2; }; } }
export function main(): void {}