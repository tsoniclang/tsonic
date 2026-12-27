function f(): void { let n = 1; let k = (): void => {}; let j = (): void => { k = (): void => { n = 2; }; }; }
export function main(): void {}