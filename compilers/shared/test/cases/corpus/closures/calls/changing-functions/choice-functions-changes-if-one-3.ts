function f(b: boolean): void { let n = 1; let j = (): void => { n = 2; }; let i = (): void => {}; (b ? j : i)(); }
export function main(): void {}