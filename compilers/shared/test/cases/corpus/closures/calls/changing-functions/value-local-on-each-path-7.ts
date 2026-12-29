function f(b: boolean): void { let n = 1; let k = (): void => {}; while (b) { const j = (): void => { k(); }; j(); k = (): void => { n = 2; }; } }
export function main(): void {}