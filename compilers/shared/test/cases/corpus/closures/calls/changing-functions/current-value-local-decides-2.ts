function run(k: () => void): void { k(); }
function f(b: boolean): void { let n = 1; let k = (): void => {}; if (b) { k = (): void => { n = 2; }; } run(k); }
export function main(): void {}